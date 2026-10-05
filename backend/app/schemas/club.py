"""Planlar ve ekip panosu için Pydantic şemaları."""
from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.club import MessageKind, PlanStatus, TaskStatus
from app.schemas.content import HttpsUrl


# ── Planlar (etkinlik / yol haritası) ─────────────────────────────────────
class PlanBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    summary: str = Field(..., min_length=1, max_length=10000)
    content: Optional[str] = Field(None, max_length=50000)
    image_url: Optional[HttpsUrl] = Field(None, max_length=2048)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: PlanStatus = PlanStatus.PLANNED


class PlanCreate(PlanBase):
    pass


class PlanUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    summary: Optional[str] = Field(None, min_length=1, max_length=10000)
    content: Optional[str] = Field(None, max_length=50000)
    image_url: Optional[HttpsUrl] = Field(None, max_length=2048)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: Optional[PlanStatus] = None


class PlanRead(PlanBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ── Ekipler ───────────────────────────────────────────────────────────────
class TeamCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=5000)


class TeamUpdate(BaseModel):
    """Ekip güncelleme (ad + açıklama). Boş bırakılan alan değişmez."""

    name: Optional[str] = Field(None, min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=5000)


class TeamRead(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    created_at: datetime
    # Kullanıcının bu ekiple ilişkisi (arayüzde "katıl" düğmesi için).
    is_member: bool = False
    member_count: int = 0
    can_access: bool = False

    model_config = ConfigDict(from_attributes=True)


# ── Ekip üyeliği ───────────────────────────────────────────────────────────
class TeamMemberCreate(BaseModel):
    user_id: int = Field(..., ge=1)
    # "uye" (varsayılan) veya "baskan" (görev dağıtabilir gibi rozet).
    member_role: str = Field("uye", max_length=40)


class TeamMemberRead(BaseModel):
    id: int
    team_id: int
    user_id: int
    user_name: str
    user_role: str
    member_role: str
    added_at: datetime


# ── Görevler ──────────────────────────────────────────────────────────────
class TeamTaskCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=5000)
    assignee_id: Optional[int] = None
    due_date: Optional[date] = None


class TeamTaskUpdate(BaseModel):
    """Parçalı güncelleme: üyeler ilerleme/durum, staff her şeyi değiştirebilir."""

    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=5000)
    assignee_id: Optional[int] = None
    due_date: Optional[date] = None
    progress: Optional[int] = Field(None, ge=0, le=100)
    status: Optional[TaskStatus] = None


class TeamTaskRead(BaseModel):
    id: int
    team_id: int
    title: str
    description: Optional[str] = None
    assignee_id: Optional[int] = None
    created_by: Optional[int] = None
    due_date: Optional[date] = None
    progress: int
    status: TaskStatus
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ── Ekip mesajları (duyuru + konuşma) ─────────────────────────────────────
class TeamMessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)
    kind: MessageKind = MessageKind.MESSAGE


class TeamMessageUpdate(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)


class TeamMessagePin(BaseModel):
    """Sabit tutma süresi: gün sayısı veya bitiş tarihi (ikisi de boşsa kaldırır)."""

    days: Optional[int] = Field(None, ge=1, le=365)
    pinned_until: Optional[str] = None


class TeamMessageRead(BaseModel):
    id: int
    team_id: int
    user_id: Optional[int] = None
    content: str
    kind: MessageKind
    created_at: datetime
    pinned: bool = False
    pinned_until: Optional[datetime] = None
    edited: bool = False

    model_config = ConfigDict(from_attributes=True)