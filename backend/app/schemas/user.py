from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Optional
from datetime import datetime
from app.models.user import MemberCategory, UserRole


class UserBase(BaseModel):
    """Kullanıcı temel şeması.

    Not: "sınıf/bölüm" (grade) alanı kullanıcı kaydından kaldırıldı;
    sadece eski kayıtlar için UserRead içinde dönüyor.
    """
    username: str = Field(..., min_length=3, max_length=50, description="Kullanıcı adı")
    email: EmailStr = Field(..., description="E-posta adresi")
    role: UserRole = Field(default=UserRole.JUNIOR, description="Kullanıcı rolü (admin/senior/junior)")
    category: MemberCategory = MemberCategory.STUDENT
    active: bool = True
    team_role: Optional[str] = Field(None, max_length=100)
    project_association: Optional[str] = Field(None, max_length=200)
    full_name: Optional[str] = Field(None, max_length=100)
    phone: Optional[str] = Field(None, max_length=30)


class UserCreate(UserBase):
    """Kullanıcı oluşturma şeması."""
    password: str = Field(..., min_length=8, max_length=100, description="Şifre")


class UserUpdate(BaseModel):
    """Kullanıcı güncelleme şeması."""
    username: Optional[str] = Field(None, min_length=3, max_length=50)
    email: Optional[EmailStr] = None
    role: Optional[UserRole] = None
    category: Optional[MemberCategory] = None
    active: Optional[bool] = None
    team_role: Optional[str] = Field(None, max_length=100)
    project_association: Optional[str] = Field(None, max_length=200)
    full_name: Optional[str] = Field(None, max_length=100)
    phone: Optional[str] = Field(None, max_length=30)
    password: Optional[str] = Field(None, min_length=8, max_length=100)


class UserRead(UserBase):
    """Kullanıcı okuma şeması (yanıt için)."""
    id: int
    created_at: datetime
    grade: Optional[str] = Field(None, max_length=50, description="Eski kayıtlar için sınıf/bölüm")

    model_config = ConfigDict(from_attributes=True)


class UserReadWithTokens(UserRead):
    """Token ile birlikte kullanıcı yanıtı."""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int