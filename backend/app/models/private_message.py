"""İki kullanıcı arasındaki özel sohbet (DM).

Neden ayrı tablo? Kulüp sohbeti (`chat_messages`) herkese açıktır ve
haftalık silinir. Özel sohbet ise İKİ KİŞİYE özeldir: gönderen ve alıcı
dışında kimse (staff/ admin dahil) okuyamaz. Bu gizlilik, satır düzeyinde
`sender_id`/`recipient_id` filtresiyle zorlanır — oturum kapatma veya
rol değişimi bu filtreyi aşamaz.

Yaşam süresi: özel mesajlar HAFTALIK TEMİZLİKTEN ETKİLENMEZ (pazartesi
süngeri `chat_messages`'e dokunur). Sohbet, konuşma geçmişi olmalıdır.

Okundu işareti: `read_at` alıcı ilk kez okuduğunda dolar. Okunmamış
sayısı bu sütundan hesaplanır; bildirim rozeti buraya bakar.
"""
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.mesaj_sifreleme import SifreliMetin
from app.db.base import Base, utcnow


class PrivateMessage(Base):
    """Gönderen-arası tek bir özel mesaj satırı."""

    __tablename__ = "private_messages"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    sender_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    recipient_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    content: Mapped[str] = mapped_column(SifreliMetin("private_messages.content"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow,
        nullable=False, index=True,
    )
    # NULL => henüz okunmadı. Alıcı mesajı görüntüleyince dolar.
    read_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # `sender_id` ve `recipient_id` ikisi de users.id'ye gider; SQLAlchemy
    # hangisinin hangi ilişki olduğunu tahmin edemez → foreign_keys ZORUNLU.
    sender: Mapped["User"] = relationship(  # noqa: F821
        "User", foreign_keys=[sender_id]
    )
    recipient: Mapped["User"] = relationship(  # noqa: F821
        "User", foreign_keys=[recipient_id]
    )
