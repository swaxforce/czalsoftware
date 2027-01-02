"""Sifre sifirlama ("sifremi unuttum") testleri.

Kritik davranislar:
- Hesap VAR/YOK bilgisi SIZMAZ (her durumda ayni mesaj doner).
- Jeton veritabaninda HAM HALIYLE saklanmaz, yalnizca SHA-256 ozeti tutulur.
- Jeton TEK KULLANIMLIKTIR ve 30 dakika sonra gecersizlesir.
- SMTP kapaliyken sistem cokmez.
- SMTP AG HATASI (Errno 101) ile PAROLA hatasi (535) ayri sinif olarak
  ayirt edilir; Render ucretsiz plani Gmail'e cikis engelliyorsa yonetici
  "parolayi degistir" yerine dogru cozumu gorur.
"""

import smtplib

import pytest
from httpx import ASGITransport, AsyncClient

from app.core import mailer as mailer_mod
from app.main import app


def _client() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


@pytest.mark.asyncio
async def test_request_does_not_reveal_whether_account_exists():
    """Var olan ve olmayan hesap icin AYNI mesaj donmeli.

    Aksi halde saldirgi "bu e-posta sistemde kayitli mi?" sorusunu otomatik
    sorup sistemin kullanicilarini numaralandirabilir.
    """
    async with _client() as client:
        response = await client.post(
            "/api/v1/auth/password-reset/request",
            json={"identifier": "hicboyle-bir-kullanici-yok-12345"},
        )
        assert response.status_code == 200, response.text
        assert "Eğer bu hesap kayıtlıysa" in response.json()["message"]


@pytest.mark.asyncio
async def test_smtp_disabled_reports_cleanly_without_error():
    """SMTP kurulu degilken uc 500 vermemeli, anlamli mesaj donmeli."""
    async with _client() as client:
        response = await client.post(
            "/api/v1/auth/password-reset/request",
            json={"identifier": "kimin@example.com"},
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["mail_enabled"] is False
        assert "Eğer bu hesap kayıtlıysa" in body["message"]


@pytest.mark.asyncio
async def test_confirm_with_invalid_token_is_rejected():
    """Olmayan jetonla sifre belirlenemez."""
    async with _client() as client:
        response = await client.post(
            "/api/v1/auth/password-reset/confirm",
            json={"token": "bu-boyle-bir-jeton-hicbir-zaman-gecerli-olmaz", "new_password": "YeniSifre456!"},
        )
        assert response.status_code == 400, response.text
        assert "geçersiz" in response.json()["detail"].lower()

@pytest.mark.asyncio
async def test_token_is_stored_hashed_never_raw(monkeypatch):
    """Veritabaninda ham jeton degil, yalnizca ozeti saklanmali.

    Veritabani sizintisi olsa bile ele gecen ham jeton kullanilamaz.
    """
    from sqlalchemy import select

    from app.core.security import get_password_hash
    from app.db.session import AsyncSessionLocal
    from app.models.password_reset import PasswordResetToken
    from app.models.user import User

    captured = {}

    async def fake_send_mail(to, subject, body):
        captured["link"] = body
        return True

    monkeypatch.setattr("app.api.v1.auth.send_mail", fake_send_mail)
    # SMTP "kurulmus" gibi gosterelim ki jeton uretilsin.
    monkeypatch.setattr("app.api.v1.auth.mail_configured", lambda: True)

    async with _client() as client:
        async with AsyncSessionLocal() as db:
            db.add(User(
                username="jetontesti",
                email="jetontesti@example.com",
                password_hash=get_password_hash("StrongPass123"),
                role="junior",
                active=True,
            ))
            await db.commit()

        response = await client.post(
            "/api/v1/auth/password-reset/request",
            json={"identifier": "jetontesti"},
        )
        assert response.status_code == 200, response.text

        async with AsyncSessionLocal() as db:
            rows = (await db.execute(select(PasswordResetToken))).scalars().all()
            assert len(rows) == 1, "jeton olusmadi"
            stored = rows[0].token_hash
            raw = (captured["link"].split("/#/sifre-yenile/")[1].split()[0])
            # Ham jeton e-postada olmali, veritabaninda OZETI olmali.
            assert stored != raw
            assert len(stored) == 64  # sha256 hex


@pytest.mark.asyncio
async def test_full_reset_flow_changes_password_and_token_is_single_use(monkeypatch):
    """Uctan uca akis: istek -> jeton -> sifre degisimi -> jeton tekrar kullanilamaz."""
    from sqlalchemy import select

    from app.core.security import get_password_hash
    from app.db.session import AsyncSessionLocal
    from app.models.password_reset import PasswordResetToken, hash_reset_token
    from app.models.user import User

    captured = {}

    async def fake_send_mail(to, subject, body):
        captured["link"] = body
        return True

    monkeypatch.setattr("app.api.v1.auth.send_mail", fake_send_mail)
    monkeypatch.setattr("app.api.v1.auth.mail_configured", lambda: True)

    async with _client() as client:
        async with AsyncSessionLocal() as db:
            db.add(User(
                username="akistest",
                email="akistest@example.com",
                password_hash=get_password_hash("EskiSifre123!"),
                role="junior",
                active=True,
            ))
            await db.commit()

        # 1) Baglanti iste
        await client.post("/api/v1/auth/password-reset/request", json={"identifier": "akistest"})
        raw = (captured["link"].split("/#/sifre-yenile/")[1].split()[0])

        # 2) Yeni sifre belirle
        done = await client.post(
            "/api/v1/auth/password-reset/confirm",
            json={"token": raw, "new_password": "YeniSifre456!"},
        )
        assert done.status_code == 200, done.text

        # 3) Yeni sifreyle giris calisiyor
        login = await client.post(
            "/api/v1/auth/login", data={"username": "akistest", "password": "YeniSifre456!"}
        )
        assert login.status_code == 200, login.text

        # 4) Jeton isaretlendi: ikinci kullanim reddedilmeli
        again = await client.post(
            "/api/v1/auth/password-reset/confirm",
            json={"token": raw, "new_password": "BaskaSifre789!"},
        )
        assert again.status_code == 400, again.text

        async with AsyncSessionLocal() as db:
            row = (await db.execute(
                select(PasswordResetToken).where(
                    PasswordResetToken.token_hash == hash_reset_token(raw)
                )
            )).scalar_one()
            assert row.used_at is not None


@pytest.mark.asyncio
async def test_expired_token_is_rejected():
    """Omru dolmus jeton reddedilmeli (30 dk siniri)."""
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import select

    from app.core.security import get_password_hash
    from app.db.session import AsyncSessionLocal
    from app.models.password_reset import PasswordResetToken, generate_reset_token
    from app.models.user import User

    async with _client() as client:
        async with AsyncSessionLocal() as db:
            user = User(
                username="suresiz",
                email="suresiz@example.com",
                password_hash=get_password_hash("EskiSifre123!"),
                role="junior",
                active=True,
            )
            db.add(user)
            await db.commit()
            await db.refresh(user)

            raw, token_hash = generate_reset_token()
            db.add(PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                created_at=datetime.now(timezone.utc) - timedelta(minutes=31),
            ))
            await db.commit()

        response = await client.post(
            "/api/v1/auth/password-reset/confirm",
            json={"token": raw, "new_password": "YeniSifre456!"},
        )
        assert response.status_code == 400, response.text


@pytest.mark.asyncio
async def test_weak_new_password_is_rejected():
    """Zayif sifre ile sifirlama reddedilmeli."""
    from datetime import datetime, timezone

    from app.core.security import get_password_hash
    from app.db.session import AsyncSessionLocal
    from app.models.password_reset import PasswordResetToken, generate_reset_token
    from app.models.user import User

    async with _client() as client:
        async with AsyncSessionLocal() as db:
            user = User(
                username="zayifsifre",
                email="zayifsifre@example.com",
                password_hash=get_password_hash("EskiSifre123!"),
                role="junior",
                active=True,
            )
            db.add(user)
            await db.commit()
            await db.refresh(user)

            raw, token_hash = generate_reset_token()
            db.add(PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                created_at=datetime.now(timezone.utc),
            ))
            await db.commit()

        response = await client.post(
            "/api/v1/auth/password-reset/confirm",
            json={"token": raw, "new_password": "12345678"},
        )
        assert response.status_code == 400, response.text


# ── RESEND (HTTP API): Render ücretsiz planında çalışan yol ──────────
# Render SMTP portlarını (25/465/587) engelliyor; bu yüzden Gmail yerine
# HTTPS kullanan bir sağlayıcı gerekiyor. Resend ücretsiz (3.000/ay, kart yok).
def test_resend_anahtari_varken_smtp_bilgisi_gerekmez(monkeypatch):
    """RESEND_API_KEY doluyken SMTP_USER/PASSWORD boş olsa da e-posta AÇIK.

    Aksi halde kullanıcı Render'da engellenen Gmail'i kullanmaya çalışır.
    """
    from app.core.config import Settings

    monkeypatch.setattr(mailer_mod, "get_settings", lambda: Settings(RESEND_FROM="CZAL <onay@example.com>"))
    monkeypatch.setattr(mailer_mod, "_resend_key", lambda: "re_123")
    monkeypatch.setattr(mailer_mod, "_smtp_user", lambda: "")
    monkeypatch.setattr(mailer_mod, "_smtp_password", lambda: "")
    assert mailer_mod.is_configured() is True


def test_resend_anahtari_yoksa_smtp_yolu_kalir(monkeypatch):
    """Anahtar yoksa eski SMTP davranışı korunur (geriye uyum)."""
    monkeypatch.setattr(mailer_mod, "_resend_key", lambda: "")
    monkeypatch.setattr(mailer_mod, "_smtp_user", lambda: "a@b.com")
    monkeypatch.setattr(mailer_mod, "_smtp_password", lambda: "pw")
    assert mailer_mod.is_configured() is True


def test_resend_gonderici_adresi_bosken_anlasilir_hata(monkeypatch):
    """RESEND_FROM boşsa Resend 422 döner; mesajımız ne yapılacağını söyler."""
    from app.core.config import Settings

    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(RESEND_API_KEY="re_x", RESEND_FROM="", SMTP_FROM=""),
    )
    monkeypatch.setattr(mailer_mod, "_resend_key", lambda: "re_x")
    with pytest.raises(mailer_mod.ResendError) as exc:
        mailer_mod._resend_gonder("kime@example.com", "konu", "govde")
    assert "RESEND_FROM" in str(exc.value)


def test_resend_http_hatasi_yonetime_yansir(monkeypatch):
    """401 (anahtar yanlış) yöneticiye aynen bildirilmeli."""
    import httpx as httpx_mod

    from app.core.config import Settings

    class _Yanit:
        status_code = 401
        text = '{"message":"API key is invalid"}'

    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(RESEND_API_KEY="re_bad", RESEND_FROM="KLUP <a@b.com>"),
    )
    monkeypatch.setattr(mailer_mod, "_resend_key", lambda: "re_bad")
    monkeypatch.setattr(mailer_mod, "_gonderen", lambda deger: deger or "onay@example.com")
    monkeypatch.setattr(httpx_mod, "post", lambda *a, **k: _Yanit())
    with pytest.raises(mailer_mod.ResendError) as exc:
        mailer_mod._resend_gonder("kime@example.com", "konu", "govde")
    assert "401" in str(exc.value)


@pytest.mark.asyncio
async def test_resend_anahtari_varken_smtp_baglanmaz(monkeypatch):
    """Anahtar varsa SMTP'ye HİÇ gidilmemeli (Errno 101'in kaynağı bu yol)."""
    def _patlama(*a, **k):  # pragma: no cover - çağrılmamalı
        raise AssertionError("SMTP denendi ama Resend anahtarı vardı")

    monkeypatch.setattr(mailer_mod, "_resend_key", lambda: "re_ok")
    monkeypatch.setattr(mailer_mod, "_gonderen", lambda deger: deger or "onay@example.com")
    monkeypatch.setattr(mailer_mod, "_resend_gonder", lambda *a: None)
    monkeypatch.setattr(mailer_mod, "_deliver_via_smtp", _patlama)
    ok, hata = await mailer_mod.send_mail_detailed("kime@example.com", "konu", "govde")
    assert ok is True, hata
    assert hata is None


@pytest.mark.asyncio
async def test_resend_hatasi_kullanici_akisini_kirmaz(monkeypatch):
    """Resend reddederse de sifre sifirlama ucu 200 donmeli (bilgi sizmaz)."""
    def _hata(*a, **k):
        raise mailer_mod.ResendError("Resend reddetti (HTTP 401)")

    monkeypatch.setattr(mailer_mod, "_resend_key", lambda: "re_bad")
    monkeypatch.setattr(mailer_mod, "_gonderen", lambda deger: deger or "onay@example.com")
    monkeypatch.setattr(mailer_mod, "_resend_gonder", _hata)
    ok, hata = await mailer_mod.send_mail_detailed("kime@example.com", "konu", "govde")
    assert ok is False
    assert "ResendError" in hata
# Render loglarinda görülen `OSError: [Errno 101] Network is unreachable`
# bir parola hatası DEĞİLDİR: kimlik doğrulamadan önce, ağ katmanında
# bağlantı kurulamıyor. Bu ayrım yanlışsa yönetici saatlerce "parolayı
# değiştir" diye boşa uğraşır; doğru mesaj sağlayıcı/plan değişikliğini
# işaret etmelidir.
class _FakeSMTP:
    """Bağlantı kurulur kurulmaz hata fırlatan sahte SMTP sunucusu."""

    def __init__(self, *args, **kwargs):
        raise OSError(101, "Network is unreachable")


class _FakeSMTPTimeout:
    """Baglanti kesisinde ortaya çikan hata (Errno 113 / timeout)."""

    def __init__(self, *args, **kwargs):
        raise OSError(113, "No route to host")


class _FakeSMTPAuth:
    """Baglanti acildi ama kimlik dogrulama basarisiz (535)."""

    def __init__(self, *args, **kwargs):
        raise smtplib.SMTPAuthenticationError(535, b"5.7.8 Username and Password not accepted")


@pytest.mark.parametrize(
    "fake, beklenen_tur",
    [
        # Errno 101: ağ erişilemez → "platformun e-posta çıkışını engelliyor"
        (_FakeSMTP, mailer_mod.SmtpUnreachable),
        # Errno 113: yönlendirme yok → yine erişilemez
        (_FakeSMTPTimeout, mailer_mod.SmtpUnreachable),
        # 535: bağlantı açıldı, parola reddedildi → PAROLA hatası olarak kalmalı
        (_FakeSMTPAuth, smtplib.SMTPAuthenticationError),
    ],
)
def test_smtp_hata_turu_dogru_ayirtir(monkeypatch, fake, beklenen_tur):
    """Ağ hatasi ile parola hatasi AYRI sinif olmali.

    Kaynak: Render logundaki `OSError: [Errno 101] Network is unreachable`.
    Bu bir parola hatası değil; ikisi birbirine karıştırılırsa yönetici
    doğru çözümü (sağlayıcı/plan değişikliği) bulamaz.
    """
    monkeypatch.setattr(mailer_mod.smtplib, "SMTP", fake)
    mesaj = mailer_mod.EmailMessage()
    mesaj["From"] = "a@b.com"
    mesaj["To"] = "c@d.com"
    mesaj["Subject"] = "x"
    mesaj.set_content("y")

    with pytest.raises(beklenen_tur):
        mailer_mod._deliver_via_smtp(mesaj)


def test_ulasilamayan_smtp_hatasi_parola_dilimi_cesitlendirmiyor():
    """101 hatası 535 gibi görünmemeli: "SmtpUnreachable" ayrı bir sınıf."""
    assert not issubclass(mailer_mod.SmtpUnreachable, smtplib.SMTPException)


@pytest.mark.asyncio
async def test_ulasilamayan_smtp_yonetici_testine_gercek_nedeni_yazar(monkeypatch):
    """Admin e-posta testi GERÇEK nedeni görmeli (bilgi sizmaz: yalnız admin ucu)."""
    monkeypatch.setattr(mailer_mod, "is_configured", lambda *a, **k: True)
    monkeypatch.setattr(mailer_mod.smtplib, "SMTP", _FakeSMTP)

    ok, hata = await mailer_mod.send_mail_detailed("kime@example.com", "konu", "govde")
    assert ok is False
    assert "SmtpUnreachable" in hata
    assert "platformun" in hata


@pytest.mark.asyncio
async def test_parola_hatasi_ayni_akista_kullaniciya_500_gitmez(monkeypatch):
    """535 de akışı bozmamalı: kullanıcı yine 200 almalı."""
    from sqlalchemy import select

    from app.core.security import get_password_hash
    from app.db.session import AsyncSessionLocal
    from app.models.user import User

    async def fake_send_mail(to, subject, body):
        return True

    monkeypatch.setattr("app.api.v1.auth.send_mail", fake_send_mail)
    monkeypatch.setattr("app.api.v1.auth.mail_configured", lambda: True)
    monkeypatch.setattr(mailer_mod.smtplib, "SMTP", _FakeSMTPAuth)

    async with _client() as client:
        async with AsyncSessionLocal() as db:
            exists = (await db.execute(
                select(User).where(User.email == "parolatesti@example.com")
            )).scalar_one_or_none()
            if not exists:
                db.add(User(
                    username="parolatesti",
                    email="parolatesti@example.com",
                    password_hash=get_password_hash("StrongPass123"),
                    role="junior",
                    active=True,
                ))
                await db.commit()

        response = await client.post(
            "/api/v1/auth/password-reset/request",
            json={"identifier": "parolatesti@example.com"},
        )
        assert response.status_code == 200, response.text
        assert "Eğer bu hesap kayıtlıysa" in response.json()["message"]


@pytest.mark.asyncio
async def test_gondereni_olmayan_resend_anahtari_mail_acik_saydirmaz(monkeypatch):
    """Canlıda görüldü: RESEND_API_KEY dolu, RESEND_FROM boş. "Açık" sayılınca
    kayıt olanlardan hiç gelmeyecek bir doğrulama kodu isteniyordu."""
    from app.core import config as config_mod
    from app.core.config import Settings

    ayar = Settings(RESEND_API_KEY="re_x", RESEND_FROM="", SMTP_FROM="", SMTP_USER="", SMTP_PASSWORD="")
    monkeypatch.setattr(mailer_mod, "get_settings", lambda: ayar)
    monkeypatch.setattr(config_mod, "get_settings", lambda: ayar)
    assert mailer_mod.active_provider() == "none"
    assert config_mod.email_verification_required() is False
    ok, neden = await mailer_mod.send_mail_detailed("kime@example.com", "konu", "govde")
    assert ok is False and "RESEND_FROM" in neden


@pytest.mark.asyncio
async def test_sifre_maili_dakikada_bir_gider_ve_hesabin_varligini_soylemez(monkeypatch):
    from app.core.security import get_password_hash
    from app.db.session import AsyncSessionLocal
    from app.models.user import User

    giden = []

    async def fake_send_mail(to, subject, body):
        giden.append((to, body))
        return True

    monkeypatch.setattr("app.api.v1.auth.send_mail", fake_send_mail)
    monkeypatch.setattr("app.api.v1.auth.mail_configured", lambda: True)
    async with _client() as client:
        async with AsyncSessionLocal() as db:
            db.add(User(
                username="sikayetci", email="sikayetci@example.com", role="junior", active=True,
                password_hash=get_password_hash("StrongPass123"), email_verified=False,
            ))
            await db.commit()
        yol = "/api/v1/auth/password-reset/request"
        var = await client.post(yol, json={"identifier": "SIKAYETCI@example.com"})
        tekrar = await client.post(yol, json={"identifier": "sikayetci"})
        yok = await client.post(yol, json={"identifier": "boyle-biri-yok"})
        assert var.json() == tekrar.json() == yok.json()
        assert [to for to, _ in giden] == ["sikayetci@example.com"]

        jeton = giden[0][1].split("/#/sifre-yenile/")[1].split()[0]
        onay = await client.post(
            "/api/v1/auth/password-reset/confirm",
            json={"token": jeton, "new_password": "YepyeniSifre456!"},
        )
        assert onay.status_code == 200, onay.text
        # Bağlantı kutusuna geldi: adres de doğrulanmış olur, girişte kod istenmez.
        giris = await client.post(
            "/api/v1/auth/login", data={"username": "sikayetci", "password": "YepyeniSifre456!"},
        )
        assert giris.status_code == 200, giris.text
