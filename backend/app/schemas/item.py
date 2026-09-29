from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.models.item import ItemStatus
from app.schemas.content import HttpsUrl


class ItemCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    serial_number: Optional[str] = Field(None, max_length=100)
    image_url: Optional[HttpsUrl] = Field(None, max_length=2048)
    category_id: Optional[int] = None
    status: ItemStatus = ItemStatus.AVAILABLE
    holder_id: Optional[int] = None
    location_id: Optional[int] = None
    specs: Optional[str] = Field(
        None,
        max_length=2000,
        description='Teknik özellikler: {"cpu":"...","ram":"16GB","gpu":"..."} JSON metni',
    )
    quantity: int = Field(0, ge=0)
    min_quantity: int = Field(0, ge=0)


class ItemUpdate(BaseModel):
    """Parçalı güncelleme; stok miktarı buradan değiştirilemez.

    Miktar değişimleri yalnızca stock-movements uçları üzerinden yapılır;
    böylece her değişikliğin hareket kaydı (önce/sonra + sebep) olur.
    """
    name: Optional[str] = Field(None, min_length=1, max_length=200)
    serial_number: Optional[str] = Field(None, max_length=100)
    image_url: Optional[HttpsUrl] = Field(None, max_length=2048)
    category_id: Optional[int] = None
    status: Optional[ItemStatus] = None
    holder_id: Optional[int] = None
    location_id: Optional[int] = None
    specs: Optional[str] = Field(None, max_length=2000)
    min_quantity: Optional[int] = Field(None, ge=0)


class ItemRead(BaseModel):
    id: int
    name: str
    serial_number: Optional[str]
    image_url: Optional[str] = None
    category_id: Optional[int]
    status: ItemStatus
    holder_id: Optional[int]
    location_id: Optional[int]
    specs: Optional[str] = None
    quantity: int
    min_quantity: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}