import enum
from datetime import datetime
from typing import Optional
from sqlalchemy import String, DateTime, Enum, ForeignKey, Integer, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, utcnow


class ItemStatus(str, enum.Enum):
    AVAILABLE = "available"
    IN_USE = "in_use"
    MAINTENANCE = "maintenance"
    RETIRED = "retired"


class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    serial_number: Mapped[Optional[str]] = mapped_column(String(100), unique=True, nullable=True)
    # İnternetten link: dosya yüklenmez, depolama alanına yazılmaz.
    image_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    category_id: Mapped[Optional[int]] = mapped_column(ForeignKey("categories.id"), nullable=True)
    status: Mapped[ItemStatus] = mapped_column(Enum(ItemStatus), default=ItemStatus.AVAILABLE, nullable=False)
    holder_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    location_id: Mapped[Optional[int]] = mapped_column(ForeignKey("locations.id"), nullable=True)
    # Teknik özellikler (CPU/RAM/GPU...) — JSON metin olarak saklanır.
    specs: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    min_quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # Dolu: ürün stoktan silindi. Hareket/ödünç geçmişi bozulmasın diye satır
    # durur ama hiçbir listede görünmez, yeni işlem de yapılamaz.
    archived_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        default=utcnow,
        onupdate=utcnow,
        nullable=False
    )

    # Relationships
    category: Mapped[Optional["Category"]] = relationship("Category", back_populates="items")
    holder: Mapped[Optional["User"]] = relationship("User", back_populates="items")
    location: Mapped[Optional["Location"]] = relationship("Location", back_populates="items")
    transactions: Mapped[list["Transaction"]] = relationship("Transaction", back_populates="item")
    stock_movements: Mapped[list["StockMovement"]] = relationship(
        "StockMovement", back_populates="item"
    )