from datetime import date as DateType, datetime
from typing import Annotated

from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, StringConstraints

from app.models.content import PublicationStatus


HttpsUrl = Annotated[str, StringConstraints(pattern=r"^https://\S+$")]


class PublicationBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    summary: str = Field(..., min_length=1, max_length=10000)
    content: str | None = Field(None, max_length=50000)
    image_url: HttpsUrl | None = None
    date: DateType
    status: PublicationStatus = PublicationStatus.DRAFT


class PublicationCreate(PublicationBase):
    pass


class PublicationUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    summary: str | None = Field(None, min_length=1, max_length=10000)
    content: str | None = Field(None, max_length=50000)
    image_url: HttpsUrl | None = None
    date: DateType | None = None
    status: PublicationStatus | None = None


class PublicationRead(PublicationBase):
    id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class MemberBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    role: str = Field(..., min_length=1, max_length=100)
    grade: str | None = Field(None, max_length=50)
    alumni: bool = False
    category: str = Field("student", max_length=30)
    team_role: str | None = Field(None, max_length=100)
    project_association: str | None = Field(None, max_length=200)
    active: bool = True


class MemberCreate(MemberBase):
    pass


class MemberUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=150)
    role: str | None = Field(None, min_length=1, max_length=100)
    grade: str | None = Field(None, max_length=50)
    alumni: bool | None = None
    active: bool | None = None
    category: str | None = Field(None, max_length=30)
    team_role: str | None = Field(None, max_length=100)
    project_association: str | None = Field(None, max_length=200)


class MemberRead(MemberBase):
    id: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class CodeEntryBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(..., min_length=1, max_length=10000)
    # Depo zorunlu DEGIL: bazi kayitlar yalnizca Google Drive/indirme
    # baglantisi tasir. Once zorunluydu ve Drive linkli kayit girilemiyordu.
    repository_url: AnyHttpUrl | None = None
    language: str = Field(..., min_length=1, max_length=80)
    version: str | None = Field(None, max_length=80)
    image_url: AnyHttpUrl | None = None
    published: bool = False


class CodeEntryCreate(CodeEntryBase):
    pass


class CodeEntryUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = Field(None, min_length=1, max_length=10000)
    repository_url: AnyHttpUrl | None = None
    language: str | None = Field(None, min_length=1, max_length=80)
    version: str | None = Field(None, max_length=80)
    image_url: AnyHttpUrl | None = None
    published: bool | None = None


class CodeEntryRead(CodeEntryBase):
    id: int
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)
