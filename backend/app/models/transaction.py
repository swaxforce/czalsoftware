import enum
from datetime import datetime
from sqlalchemy import DateTime, Enum, ForeignKey, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, utcnow


class TransactionActionType(str, enum.Enum):
    ASSIGNED = "assigned"
    RELEASED = "released"
    CREATED = "created"
    UPDATED = "updated"


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    action_type: Mapped[TransactionActionType] = mapped_column(Enum(TransactionActionType), nullable=False)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )

    # Relationships
    item: Mapped["Item"] = relationship("Item", back_populates="transactions")
    user: Mapped["User"] = relationship("User", back_populates="transactions")