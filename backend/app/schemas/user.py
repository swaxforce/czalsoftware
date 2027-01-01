from pydantic import BaseModel, EmailStr, Field, ConfigDict, field_validator, model_validator
from typing import Any, Optional
from datetime import datetime
from app.models.user import MemberCategory, UserRole


def _validate_safe_http_url(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    s = v.strip()
    if not s:
        return None
    lowered = s.lower()
    if not (lowered.startswith("https://") or lowered.startswith("http://")):
        raise ValueError("Görsel bağlantısı http:// veya https:// ile başlamalıdır.")
    return s
class UserBase(BaseModel):
    """Kullanıcı temel şeması.
    Notlar:
    - "sınıf/bölüm" (grade) alanı kullanıcı kaydından kaldırıldı;
      sadece eski kayıtlar için UserRead içinde dönüyor.
    - email OKUMA tarafinda str'dir: EmailStr .local/.test gibi guvenli
      domainleri reddedince tum kullanici listesi 500 oluyordu.
      Yazma (UserCreate/UserUpdate) EmailStr ile dogrulanmaya devam eder.
    """
    username: str = Field(..., min_length=3, max_length=50, description="Kullanıcı adı")
    email: str = Field(..., max_length=100, description="E-posta adresi")
    role: UserRole = Field(default=UserRole.JUNIOR, description="Kullanıcı rolü (admin/senior/junior)")
    category: MemberCategory = MemberCategory.STUDENT
    active: bool = True
    team_role: Optional[str] = Field(None, max_length=100)
    project_association: Optional[str] = Field(None, max_length=200)
    full_name: Optional[str] = Field(None, max_length=100)
    phone: Optional[str] = Field(None, max_length=30)
    # Istege bagli profil fotografi (URL). Bos birakilirsa arayuz avatar uretir.
    avatar_url: Optional[str] = Field(None, max_length=500)
class UserCreate(UserBase):
    """Kullanıcı oluşturma şeması (yazılırken e-posta biçimi doğrulanır)."""
    email: EmailStr = Field(..., max_length=100, description="E-posta adresi")
    password: str = Field(..., min_length=8, max_length=100, description="Şifre")
    _validate_avatar = field_validator("avatar_url")(_validate_safe_http_url)
class UserUpdate(BaseModel):
    """Kullanıcı güncelleme şeması (parçalı — istenen alanlar güncellenir).
    Formdan boş gelen değerler ("" / sadece boşluk) None kabul edilir; böylece
    "boş bırakılan alan değiştirilmez" akışı bozulmaz ve Pydantic'in İngilizce
    "String should have at least 8 characters" hatası kullanıcıya sızmaz.
    """
    username: Optional[str] = Field(None, min_length=3, max_length=50)
    email: Optional[EmailStr] = None
    role: Optional[UserRole] = None
    category: Optional[MemberCategory] = None
    active: Optional[bool] = None
    team_role: Optional[str] = Field(None, max_length=100)
    project_association: Optional[str] = Field(None, max_length=200)
    full_name: Optional[str] = Field(None, max_length=100)
    phone: Optional[str] = Field(None, max_length=30)
    avatar_url: Optional[str] = Field(None, max_length=500)
    password: Optional[str] = Field(None, min_length=8, max_length=100)
    _validate_avatar = field_validator("avatar_url")(_validate_safe_http_url)
    @model_validator(mode="before")
    @classmethod
    def _bos_degerleri_none_yap(cls, data: Any) -> Any:
        if isinstance(data, dict):
            return {
                key: (None if isinstance(value, str) and value.strip() == "" else value)
                for key, value in data.items()
            }
        return data
class OwnAccountUpdate(UserUpdate):
    """Kendi hesabini guncelleme: sifre ve e-posta mevcut sifreyle degisir."""
    current_password: Optional[str] = Field(None, max_length=100)
class UserRead(UserBase):
    """Kullanıcı okuma şeması (yanıt için).
    `is_owner` ve `email_verified` yalnızca OKUMA tarafında döner: yazma
    şemalarına bilerek eklenmedi; API üzerinden doğrudan değiştirilemez.
    """
    id: int
    created_at: datetime
    is_owner: bool = False
    email_verified: bool = True
    must_change_password: bool = False
    grade: Optional[str] = Field(None, max_length=50, description="Eski kayıtlar için sınıf/bölüm")
    model_config = ConfigDict(from_attributes=True)
class DirectoryEntry(BaseModel):
    """Aktif uye dizini girdisi.
    Bilerek MINIMAL: e-posta, telefon ve kullanici adi gibi hassas alanlar
    yer almaz. Junior da bu listeyi gorebilir (kim, hangi rolde).
    """
    id: int
    full_name: str
    team_role: Optional[str] = None
    category: Optional[str] = None
    role: str
    # Istege bagli profil fotografi. Uye kartinda gosterilir; bos ise arayuz
    # isimden avatar uretir. Hassas veri DEGILDIR (herkese acik bir URL).
    avatar_url: Optional[str] = Field(None, max_length=500)
    model_config = ConfigDict(from_attributes=True)
class PasswordResetRequest(BaseModel):
    """Sifre sifirlama baglantisi istiyorum.
    Kullanici kullanici adini VEYA e-posta adresini yazabilir.
    """
    identifier: str = Field(..., min_length=3, max_length=100, description="Kullanici adi veya e-posta")
class PasswordResetConfirm(BaseModel):
    """E-postadaki jetonla yeni sifre belirleme."""
    token: str = Field(..., min_length=20, max_length=200, description="E-postadaki sifre sifirlama jetonu")
    new_password: str = Field(..., min_length=8, max_length=100, description="Yeni sifre")
class EmailVerificationConfirm(BaseModel):
    """E-postaya gönderilen 6 haneli doğrulama kodunu onaylama."""
    identifier: str = Field(..., min_length=3, max_length=100, description="Kullanıcı adı veya e-posta")
    code: str = Field(..., min_length=1, max_length=12, description="6 haneli doğrulama kodu")
class EmailVerificationResend(BaseModel):
    """Doğrulama kodunu yeniden gönderme isteği."""
    identifier: str = Field(..., min_length=3, max_length=100, description="Kullanıcı adı veya e-posta")
class UserReadWithTokens(UserRead):
    """Token ile birlikte kullanıcı yanıtı."""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
class MailTestRequest(BaseModel):
    """Yonnetici e-posta testi istegi (POST /auth/mail-test).
    Bos birakilirsa yonetcinin kendi adresine gonderilir.
"""
    to: Optional[EmailStr] = None
