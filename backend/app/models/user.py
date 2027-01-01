import enum
from datetime import datetime
from typing import List
from sqlalchemy import Boolean, String, DateTime, Enum, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, utcnow


class UserRole(str, enum.Enum):
    """Panel rolleri.

    admin  : Tum sistem yonetimi
    senior : Uye/ekipman/icerik islemleri (eski adi "yetkili")
    junior : Goruntuleme, arama, filtreleme (eski adi "comez")
    """

    ADMIN = "admin"
    SENIOR = "senior"
    JUNIOR = "junior"


class MemberCategory(str, enum.Enum):
    STUDENT = "student"
    ALUMNI = "alumni"
    TEACHER = "teacher"
    OTHER = "other"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        # values_callable: veritabaninda enum ISIMLERI (ADMIN/JUNIOR) degil,
        # kucuk harfli DEGERLER (admin/junior) saklanir. Eski migration
        # userrole tipini 'admin'/'yetkili'/'comez' etiketleriyle olusturmustu;
        # ayni sebepten native enum yerine varchar kullaniyoruz.
        Enum(
            UserRole,
            name="userrole",
            native_enum=False,
            length=20,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        default=UserRole.JUNIOR,
        server_default=UserRole.JUNIOR.value,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )

    # Relationships
    items: Mapped[List["Item"]] = relationship("Item", back_populates="holder")
    transactions: Mapped[List["Transaction"]] = relationship("Transaction", back_populates="user")
    stock_movements: Mapped[List["StockMovement"]] = relationship(
        "StockMovement", back_populates="user"
    )
    audit_logs: Mapped[List["AuditLog"]] = relationship("AuditLog", back_populates="user")

    category: Mapped[MemberCategory] = mapped_column(
        Enum(MemberCategory), default=MemberCategory.STUDENT, nullable=False
    )
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    email_verified: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false"), nullable=False
    )
    # Eski ortak şifreyle girince açılır: üye yeni şifre belirleyene kadar
    # panelin geri kalanı kapalıdır.
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false"), nullable=False
    )
    # Kurucu (owner) hesabi: tum adminler ayni yetkilere sahiptir ama kurucu
    # hicbir yonetici tarafindan dusurulemez / pasiflestirilemez. Bootstrap
    # admini isaretlenir; panelden olusturulan adminler owner OLMAZ.
    is_owner: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    grade: Mapped[str | None] = mapped_column(String(50), nullable=True)
    team_role: Mapped[str | None] = mapped_column(String(100), nullable=True)
    project_association: Mapped[str | None] = mapped_column(String(200), nullable=True)
    full_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    # Istege bagli profil fotografi (URL). Dosya yuklenmez; uye kartinda
    # gorsel olarak gosterilir, resim yoksa arayuz isimden avatar uretir.
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)