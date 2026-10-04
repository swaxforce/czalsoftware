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
def is_configured(explicit=None) -> bool:
    settings = get_settings()
    host_raw = settings.SMTP_HOST or ""
    if not host_raw.strip() and "SMTP_HOST" in settings.model_fields_set:
        return False
    return bool(_smtp_user() and _smtp_password())
def frontend_url() -> str:
    """Şifre sıfırlama bağlantısının taban adresi (sonuçta '/' atılır)."""
    return (get_settings().FRONTEND_URL or "").rstrip("/")
def _deliver_via_smtp(message: EmailMessage) -> None:
    """SMTP'yi senkron calistirir (asagida thread icinden cagrilir).
    Gmail 587 + STARTTLS kullanır. 465 (SSL) Gmail'de desteklenmez; bu
    yüzden sabit STARTTLS ile gidiyoruz.
    """
    context = ssl.create_default_context()
    settings = get_settings()
    with smtplib.SMTP(_smtp_host(), settings.SMTP_PORT, timeout=20) as server:
        server.starttls(context=context)
        server.login(_smtp_user(), _smtp_password())
        server.send_message(message)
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
        logger.warning("SMTP kurulu degil; e-posta gonderilmedi (alici: %s)", to)
        return False, (
            "SMTP yapilandirmasi eksik: SMTP_USER ve SMTP_PASSWORD dolu olmali "
            "(Gmail'de 16 haneli uygulama parolasi gerekir)."
        )

    settings = get_settings()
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
