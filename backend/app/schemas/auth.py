from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class Token(BaseModel):
    """Token yanıt şeması."""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class TokenData(BaseModel):
    """Token payload verisi."""
    sub: Optional[str] = None
    user_id: Optional[int] = None
    username: Optional[str] = None
    role: Optional[str] = None
    exp: Optional[datetime] = None
    token_type: Optional[str] = None


class RefreshTokenRequest(BaseModel):
    """Refresh token isteği."""
    refresh_token: str = Field(..., description="Refresh token")


class TokenPayload(BaseModel):
    """Token payload şeması (internal kullanım için)."""
    sub: str
    user_id: int
    username: str
    role: str
    exp: datetime
    type: str