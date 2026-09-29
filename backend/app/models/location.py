import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utcnow


class LocationKind(str, enum.Enum):
    ROOM = "room"
    CABINET = "cabinet"
    SHELF = "shelf"
    BIN = "bin"


class Location(Base):
    __tablename__ = "locations"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    kind: Mapped[LocationKind] = mapped_column(Enum(LocationKind), nullable=False)
    parent_id: Mapped[Optional[int]] = mapped_column(ForeignKey("locations.id"), nullable=True)
    # SVG oda haritası için konum (yüzde 0-100) ve boyut.
    map_x: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    map_y: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    map_w: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    map_h: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    # Dolap/raf için kaç göz (raf) var.
    slots: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )

    parent: Mapped[Optional["Location"]] = relationship(
        "Location", remote_side=[id], back_populates="children"
    )
    children: Mapped[list["Location"]] = relationship("Location", back_populates="parent")
    items: Mapped[list["Item"]] = relationship("Item", back_populates="location")