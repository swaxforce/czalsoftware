from typing import Any, Type

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin, require_admin_or_yetkili
from app.db.session import get_db
from app.models.content import Achievement, Announcement, CodeEntry, Member, PublicationStatus
from app.models.user import User
from app.schemas.content import (
    CodeEntryCreate, CodeEntryRead, CodeEntryUpdate, MemberCreate, MemberRead, MemberUpdate,
    PublicationCreate, PublicationRead, PublicationUpdate,
)


def _stringify_urls(data: dict[str, Any]) -> dict[str, Any]:
    # repository_url artık opsiyonel: bos gelirse None kalir (model nullable).
    for key in ("image_url", "repository_url"):
        if data.get(key) is not None:
            data[key] = str(data[key])
    return data


def publication_router(model: Type[Announcement] | Type[Achievement], prefix: str, tag: str):
    router = APIRouter(prefix=prefix, tags=[tag])

    @router.get("", response_model=list[PublicationRead])
    async def list_publications(db: AsyncSession = Depends(get_db)):
        result = await db.execute(
            select(model)
            .where(model.status == PublicationStatus.PUBLISHED)
            .order_by(model.date.desc(), model.id.desc())
        )
        return result.scalars().all()

    @router.get("/manage", response_model=list[PublicationRead])
    async def list_all_publications(
        db: AsyncSession = Depends(get_db),
        _: User = Depends(require_admin_or_yetkili),
    ):
        result = await db.execute(select(model).order_by(model.date.desc(), model.id.desc()))
        return result.scalars().all()

    @router.get("/{entry_id}", response_model=PublicationRead)
    async def get_publication(entry_id: int, db: AsyncSession = Depends(get_db)):
        result = await db.execute(
            select(model).where(
                model.id == entry_id, model.status == PublicationStatus.PUBLISHED
            )
        )
        entry = result.scalar_one_or_none()
        if entry is None:
            raise HTTPException(status_code=404, detail="Yayın bulunamadı")
        return entry

    @router.post("", response_model=PublicationRead, status_code=status.HTTP_201_CREATED)
    async def create_publication(
        payload: PublicationCreate,
        db: AsyncSession = Depends(get_db),
        _: User = Depends(require_admin_or_yetkili),
    ):
        entry = model(**_stringify_urls(payload.model_dump()))
        db.add(entry)
        await db.commit()
        await db.refresh(entry)
        return entry

    @router.put("/{entry_id}", response_model=PublicationRead)
    async def update_publication(
        entry_id: int,
        payload: PublicationUpdate,
        db: AsyncSession = Depends(get_db),
        _: User = Depends(require_admin_or_yetkili),
    ):
        entry = await db.get(model, entry_id)
        if entry is None:
            raise HTTPException(status_code=404, detail="Yayın bulunamadı")
        for key, value in _stringify_urls(payload.model_dump(exclude_unset=True)).items():
            setattr(entry, key, value)
        await db.commit()
        await db.refresh(entry)
        return entry

    @router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
    async def delete_publication(
        entry_id: int,
        db: AsyncSession = Depends(get_db),
        # Silme geri alınamaz; sadece admin onayıyla gerçekleşir.
        _: User = Depends(require_admin),
    ):
        entry = await db.get(model, entry_id)
        if entry is None:
            raise HTTPException(status_code=404, detail="Yayın bulunamadı")
        await db.delete(entry)
        await db.commit()

    return router


announcements_router = publication_router(Announcement, "/announcements", "Announcements")
achievements_router = publication_router(Achievement, "/achievements", "Achievements")

members_router = APIRouter(prefix="/members", tags=["Members"])


@members_router.get("", response_model=list[MemberRead])
async def list_members(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
    category: str | None = Query(None),
    active: bool | None = Query(None),
):
    query = select(Member).order_by(Member.name)
    if category:
        query = query.where(Member.category == category)
    if active is not None:
        query = query.where(Member.active == active)
    result = await db.execute(query)
    return result.scalars().all()


@members_router.get("/stats", response_model=list[dict])
async def member_stats(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    result = await db.execute(
        select(Member.category, func.count(Member.id).label("count"))
        .group_by(Member.category)
        .order_by(Member.category)
    )
    return [{"category": row.category, "count": row.count} for row in result]


@members_router.post("", response_model=MemberRead, status_code=status.HTTP_201_CREATED)
async def create_member(
    payload: MemberCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    member = Member(**payload.model_dump())
    db.add(member)
    await db.commit()
    await db.refresh(member)
    return member


@members_router.put("/{member_id}", response_model=MemberRead)
async def update_member(
    member_id: int, payload: MemberUpdate, db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    member = await db.get(Member, member_id)
    if member is None:
        raise HTTPException(status_code=404, detail="Üye bulunamadı")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(member, key, value)
    await db.commit()
    await db.refresh(member)
    return member


@members_router.delete("/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_member(
    member_id: int, db: AsyncSession = Depends(get_db),
    # Üye kaydı kritik veridir; sadece admin silebilir.
    _: User = Depends(require_admin),
):
    member = await db.get(Member, member_id)
    if member is None:
        raise HTTPException(status_code=404, detail="Üye bulunamadı")
    await db.delete(member)
    await db.commit()


code_router = APIRouter(prefix="/code-archive", tags=["Code Archive"])


@code_router.get("", response_model=list[CodeEntryRead])
async def list_published_code(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    result = await db.execute(
        select(CodeEntry).where(CodeEntry.published.is_(True)).order_by(CodeEntry.id.desc())
    )
    return result.scalars().all()


@code_router.get("/manage", response_model=list[CodeEntryRead])
async def list_all_code(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    result = await db.execute(select(CodeEntry).order_by(CodeEntry.id.desc()))
    return result.scalars().all()


@code_router.post("", response_model=CodeEntryRead, status_code=status.HTTP_201_CREATED)
async def create_code(
    payload: CodeEntryCreate, db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    entry = CodeEntry(**_stringify_urls(payload.model_dump()))
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return entry


@code_router.put("/{entry_id}", response_model=CodeEntryRead)
async def update_code(
    entry_id: int, payload: CodeEntryUpdate, db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    entry = await db.get(CodeEntry, entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="Kod kaydı bulunamadı")
    for key, value in _stringify_urls(payload.model_dump(exclude_unset=True)).items():
        setattr(entry, key, value)
    await db.commit()
    await db.refresh(entry)
    return entry


@code_router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_code(
    entry_id: int, db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    entry = await db.get(CodeEntry, entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail="Kod kaydı bulunamadı")
    await db.delete(entry)
    await db.commit()
