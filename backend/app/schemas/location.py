from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

from app.models.location import LocationKind


class LocationCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    kind: LocationKind
    parent_id: Optional[int] = None


class LocationRead(BaseModel):
    id: int
    name: str
    kind: LocationKind
    parent_id: Optional[int]
    created_at: datetime

    model_config = {"from_attributes": True}