"""Kullanıcıya özel notlar için Pydantic şemaları."""
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.note import NoteKind


class NoteCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    content: Optional[str] = Field(None, max_length=20000)
    kind: NoteKind = NoteKind.NOTE


class NoteUpdate(BaseModel):
    """Parçalı güncelleme: yalnızca gönderilen alanlar değişir."""

    title: Optional[str] = Field(None, min_length=1, max_length=200)
    content: Optional[str] = Field(None, max_length=20000)
    kind: Optional[NoteKind] = None
    done: Optional[bool] = None


class NoteRead(BaseModel):
    id: int
    title: str
    content: Optional[str] = None
    kind: NoteKind
    done: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)