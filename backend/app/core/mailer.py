"""SMTP ile e-posta gönderimi — "Şifremi unuttum" akışı için.
Neden ayrı modül? SMTP gönderimi üç yerden (şifre sıfırlama, ileride
bildirim) çağrılabilir; bağlantı kurulumu ve hata yutma tek yerde toplanır.
Tasarım kararı — HATA YUTULUR:
`send_mail()` transport hatasını YUTAR ve sadece loglar, istisna atmaz.
Böylece SMTP çalışmasa bile kullanıcı "bağlantı gönderildi" yanıtı alır ve
sistemde hesabı olmayan bir e-posta için "kayıtlı değil" bilgisi sızmaz.
Aksi hâlde SMTP kesintisi kullanıcıya 500 hatası olarak yansırdı.
`is_configured()` ayrıdır: SMTP kurulmamışsa arayüz bu durumu kullanıcıya
"e-posta gönderimi kapalı, yöneticine başvur" diye gösterebilir.
"""
import asyncio
import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Optional
from app.core.config import get_settings
logger = logging.getLogger("klup.mail")
def _smtp_host() -> str:
    return (get_settings().SMTP_HOST or "").strip() or "smtp.gmail.com"
def _smtp_password() -> str:
    return "".join((get_settings().SMTP_PASSWORD or "").split())
def _smtp_user() -> str:
    return (get_settings().SMTP_USER or "").strip()
def _brevo_key() -> str:
    return (get_settings().BREVO_API_KEY or "").strip()


def _resend_key() -> str:
    return (get_settings().RESEND_API_KEY or "").strip()


def active_provider() -> str:
    """Etkin e-posta sağlayıcısını döndürür: `brevo` | `resend` | `smtp` | `none`."""
    if _brevo_key():
        return "brevo"
    if _resend_key():
        return "resend"
    settings = get_settings()
    host_raw = settings.SMTP_HOST or ""
    if not host_raw.strip() and "SMTP_HOST" in settings.model_fields_set:
        return "none"
    if _smtp_user() and _smtp_password():
        return "smtp"
    return "none"


def is_configured(explicit=None) -> bool:
    """E-posta gönderimi yapılandırılmış mı?

    ÖNCELİK: Brevo HTTP API -> Resend HTTP API -> SMTP.
    Render ücretsiz planda SMTP çıkışını engelliyor (Errno 101);
    Brevo ve Resend HTTPS (443) üzerinden aynı ücretsiz planda çalışır.
    """
    if explicit is not None:
        return bool(explicit)
    return active_provider() != "none"


def frontend_url() -> str:
    """Şifre sıfırlama bağlantısının taban adresi (sonuçta '/' atılır)."""
    return (get_settings().FRONTEND_URL or "").rstrip("/")


class SmtpUnreachable(Exception):
    """SMTP sunucusuna ağ düzeyinde ulaşılamadı.

    Ayrı sınıf çünkü bu bir "parola yanlış" (535) değil, tamamen farklı
    ve düzeltmesi başka olan bir durum: platform ağ çıkışını engelliyor.
    Yönetici testi bunu kullanıcıya olduğu gibi gösterir.
    """


class BrevoError(Exception):
    """Brevo HTTP API reddetti (401 anahtar, 400/403 doğrulanmamış gönderici)."""


class ResendError(Exception):
    """Resend HTTP API reddetti (401 anahtar, 403 gönderici, 422 alan adı).

    Ayrı sınıf: SMTP ile ilgisi yoktur ve çözümü SMTP parolası DEĞİLDİR —
    Resend panelinde doğrulanmış alan adı ya da doğru API anahtarı gerekir.
    """


def _brevo_gonder(to: str, subject: str, body: str) -> None:
    """Brevo v3 HTTP API ile gönderir (300/gün ücretsiz, tek Gmail yeterli)."""
    from email.utils import parseaddr
    import httpx  # lokal import: yalnız bu yol kullanılırken gerekli

    anahtar = _brevo_key()
    settings = get_settings()
    ham_gonderen = (settings.BREVO_FROM or settings.SMTP_FROM or "").strip()
    if not ham_gonderen:
        raise BrevoError(
            "BREVO_FROM boş. Brevo'da tek bir gönderici e-posta (Gmail bile olur) "
            "doğrulayıp 'CZAL Software <adres@gmail.com>' biçiminde girin."
        )
    sender_name, sender_email = parseaddr(ham_gonderen)
    if not sender_email:
        raise BrevoError(
            "BREVO_FROM geçerli bir e-posta adresi içermiyor "
            "(örn. 'CZAL Software <adres@gmail.com>')."
        )
    sender_payload = {"email": sender_email}
    if sender_name:
        sender_payload["name"] = sender_name
    yanit = httpx.post(
        "https://api.brevo.com/v3/smtp/email",
        headers={
            "api-key": anahtar,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        json={
            "sender": sender_payload,
            "to": [{"email": to}],
            "subject": subject,
            "textContent": body,
        },
        timeout=20.0,
    )
    if yanit.status_code >= 400:
        ayrinti = (yanit.text or "").strip()[:400]
        raise BrevoError(
            f"Brevo reddetti (HTTP {yanit.status_code}): {ayrinti}"
        )


def _resend_gonder(to: str, subject: str, body: str) -> None:
    """Resend HTTP API ile gönderir (asagida thread icinden cagrilir).

    Neden HTTPS: Render ücretsiz planda SMTP portlarını (25/465/587) engelliyor
    ama HTTPS 443 açık. Bu yüzden aynı ücretsiz planda teslim mümkün.

    Kullanim: resend.com > API Keys > Create API Key (ücretsiz, kart gerekmez,
    3.000 e-posta/ay). `RESEND_FROM` için alan adı DOĞRULANMALI olmalıdır.
    """
    import httpx  # lokal import: yalnız bu yol kullanılırken gerekli

    anahtar = _resend_key()
    settings = get_settings()
    gonderen = (settings.RESEND_FROM or settings.SMTP_FROM or "").strip()
    if not gonderen:
        raise ResendError(
            "RESEND_FROM boş. Resend'de alan adını doğrulayıp "
            "'CZAL Software <onay@domaininiz>' biçiminde bir adres girin."
        )
    yanit = httpx.post(
        "https://api.resend.com/emails",
        headers={
            "Authorization": f"Bearer {anahtar}",
            "Content-Type": "application/json",
        },
        json={
            "from": gonderen,
            "to": [to],
            "subject": subject,
            "text": body,
        },
        timeout=20.0,
    )
    if yanit.status_code >= 400:
        # Yanıt gövdesi hatayı insan diliyle anlatır; yöneticinin işine yarar.
        ayrinti = (yanit.text or "").strip()[:400]
        raise ResendError(
            f"Resend reddetti (HTTP {yanit.status_code}): {ayrinti}"
        )


def _deliver_via_smtp(message: EmailMessage) -> None:
    """SMTP'yi senkron calistirir (asagida thread icinden cagrilir).
    Gmail 587 + STARTTLS kullanır. 465 (SSL) Gmail'de desteklenmez; bu
    yüzden sabit STARTTLS ile gidiyoruz.

    AĞ HATASI AYRIŞTIRILIR: Render gibi ücretsiz/paas ortamlarda
    SMTP cikisi engellenmis olabilir ve `OSError: [Errno 101] Network is
    unreachable` gelir. Bu bir kod hatasi DEGILDIR ama kullaniciya anlasilir
    bir mesaj donmek gerekir, yoksa "535" sanilip parola aranir.
    """
    context = ssl.create_default_context()
    settings = get_settings()
    host, port = _smtp_host(), settings.SMTP_PORT
    try:
        with smtplib.SMTP(host, port, timeout=20) as server:
            server.starttls(context=context)
            server.login(_smtp_user(), _smtp_password())
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        metin = str(exc)
        # Errno 101 = ağ erişilemez (genelde platformun SMTP çıkışını
        # engellemesi). 113 = host'a ulaşılamadı, -4 = arayüze ulaşılamadı.
        if "101" in metin or "Network is unreachable" in metin:
            raise SmtpUnreachable(
                f"SMTP sunucusuna ulaşılamıyor ({host}:{port}). "
                "Bu genelde platformun e-posta çıkışını engellemesidir "
                "(Render ücretsiz plan Gmail'e 25/465 portlarından bağlanmayı "
                "kısıtlar). E-posta gönderimi için ayrı bir HTTP API sağlayıcısı "
                "(ör. Brevo, Resend) ya da ücretli Render planı gerekir."
            ) from exc
        if "113" in metin or "Temporary failure" in metin or "timed out" in metin:
            raise SmtpUnreachable(
                f"SMTP sunucusuna ulaşılamıyor ({host}:{port}). "
                "Ağ engeli veya sunucu erişilebilir değil."
            ) from exc
        raise
async def send_mail(to: str, subject: str, body: str) -> bool:
    """Tek bir e-posta gönderir (async).
    SMTP BAĞLANTISI SENKRONDUR ve ağ üzerinde saniyeler sürebilir. FastAPI
    async olduğu için bunu doğrudan çağırmak event loop'u bloklar ve eşzamanlı
    TÜM istekleri (giriş dahil) dondurur. Bu yüzden bağlantı bir thread'e
    taşınıyor.
    Args:
        to: Alıcı adresi.
        subject: Konu.
        body: Düz metin gövde.
    Returns:
        Gerçekten gönderildiyse True. Başarısızsa False (loglanır).
        İstisna atmaz — çağıran akışı kesmek zorunda kalmaz.
    """
    ok, _ = await send_mail_detailed(to, subject, body)
    return ok


async def send_mail_detailed(to: str, subject: str, body: str) -> tuple:
    """E-postayi gonderir ve GERCEK sonucu dondurur: `(ok, hata_metni)`.

    Neden ayri surum? `send_mail()` kullanici akisini bozmasin diye hatayi
    yutup yalnizca loglar; boylece "gonderildi dedi ama gelmedi" durumunda
    kimse nedenini goremez. Yonetici testi (`POST /api/v1/auth/mail-test`)
    bu surumu cagirir ve ornegi Gmail'in 535 kimlik dogrulama hatasini
    dogrudan gosterir. Hata metni YALNIZCA admin ucunden doner; sifre
    sifirlama akisi yine ayni (sizintisiz) mesajini verir.
    """
    if not is_configured():
        logger.warning("E-posta kurulu degil; gonderilmedi (alici: %s)", to)
        return False, (
            "E-posta yapilandirmasi eksik. En kolay ucretsiz ve Render uyumlu yol: "
            "BREVO_API_KEY + BREVO_FROM ayarla (brevo.com, 300/gun, tek Gmail yeterli). "
            "Alternatifler: RESEND_API_KEY + RESEND_FROM veya SMTP_USER + SMTP_PASSWORD."
        )

    settings = get_settings()

    # ── YOL 1: Brevo (HTTP) ── Özel domain şart değil, 300/gün ücretsiz.
    if _brevo_key():
        try:
            await asyncio.to_thread(_brevo_gonder, to, subject, body)
        except Exception as exc:
            logger.exception("Brevo ile e-posta gonderilemedi (alici: %s)", to)
            return False, f"{type(exc).__name__}: {exc}"
        logger.info("E-posta gonderildi (Brevo) → %s", to)
        return True, None

    # ── YOL 2: Resend (HTTP) ── Render ücretsiz planda çalışır.
    if _resend_key():
        try:
            await asyncio.to_thread(_resend_gonder, to, subject, body)
        except Exception as exc:
            # Resend hatası SMTP ile ilgili değildir; tipi korunur ki
            # yönetici paneli "ResendError" görüp doğru yere baksın.
            logger.exception("Resend ile e-posta gonderilemedi (alici: %s)", to)
            return False, f"{type(exc).__name__}: {exc}"
        logger.info("E-posta gonderildi (Resend) → %s", to)
        return True, None

    # ── YOL 3: SMTP (Gmail/Brevo/Mailgun) ──
    sender = (settings.SMTP_FROM or "").strip() or _smtp_user()
    message = EmailMessage()
    message["From"] = sender
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)

    try:
        await asyncio.to_thread(_deliver_via_smtp, message)
    except Exception as exc:
        # send_mail() bu hatayi yutar (kullanici akisi bozulmasin); admin
        # testi ise GERCEK taniyi gosterir — iste bu satir "gelmeme" nedir.
        logger.exception("SMTP ile e-posta gonderilemedi (alici: %s)", to)
        return False, f"{type(exc).__name__}: {exc}"

    logger.info("E-posta gonderildi: %s (gonderen: %s)", to, sender)
    return True, None
