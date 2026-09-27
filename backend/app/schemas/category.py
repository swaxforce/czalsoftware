from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class CategoryCreate(BaseModel):
    """Kategori oluşturma şeması."""
    name: str = Field(..., min_length=1, max_length=100, description="Kategori adı")
    description: Optional[str] = Field(None, description="Kategori açıklaması")


class CategoryUpdate(BaseModel):
    """Kategori güncelleme şeması."""
    name: Optional[str] = Field(None, min_length=1, max_length=100, description="Kategori adı")
    description: Optional[str] = Field(None, description="Kategori açıklaması")


class CategoryRead(BaseModel):
    """Kategori okuma şeması (yanıt için)."""
    id: int
    name: str
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}