"""Sifre sifirlama ("sifremi unuttum") testleri.

Kritik davranislar:
- Hesap VAR/YOK bilgisi SIZMAZ (her durumda ayni mesaj doner).
- Jeton veritabaninda HAM HALIYLE saklanmaz, yalnizca SHA-256 ozeti tutulur.
- Jeton TEK KULLANIMLIKTIR ve 30 dakika sonra gecersizlesir.
- SMTP kapaliyken sistem cokmez.
"""

import pytest
from httpx import ASGITransport, AsyncClient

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
            raw = (captured["link"].split("token=")[1].split()[0])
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
        raw = (captured["link"].split("token=")[1].split()[0])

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
