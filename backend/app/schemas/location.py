from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.models.location import LocationKind


class LocationCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    kind: LocationKind
    parent_id: Optional[int] = None
    # SVG oda haritası: 0-100 yüzde koordinatlar.
    map_x: Optional[int] = Field(None, ge=0, le=100)
    map_y: Optional[int] = Field(None, ge=0, le=100)
    map_w: int = Field(100, ge=5, le=100)
    map_h: int = Field(100, ge=5, le=100)
    slots: int = Field(1, ge=1, le=50)


class LocationUpdate(BaseModel):
    """Raf/oda düzenleme. Boş bırakılan alan değişmez."""

    name: Optional[str] = Field(None, min_length=1, max_length=100)
    kind: Optional[LocationKind] = None
    map_x: Optional[int] = Field(None, ge=0, le=100)
    map_y: Optional[int] = Field(None, ge=0, le=100)
    map_w: Optional[int] = Field(None, ge=5, le=100)
    map_h: Optional[int] = Field(None, ge=5, le=100)
    slots: Optional[int] = Field(None, ge=1, le=50)


class LocationMoveItems(BaseModel):
    """Bu raftaki ürünleri hedef rafa taşıma."""

    target_location_id: int = Field(..., ge=1)


class LocationRead(BaseModel):
    id: int
    name: str
    kind: LocationKind
    parent_id: Optional[int]
    map_x: Optional[int] = None
    map_y: Optional[int] = None
    map_w: int = 100
    map_h: int = 100
    slots: int = 1
    created_at: datetime

    model_config = {"from_attributes": True}