from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin_or_yetkili
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.location import Location
from app.models.user import User
from app.schemas.location import LocationCreate, LocationRead

router = APIRouter(prefix="/locations", tags=["Locations"])


@router.get("", response_model=List[LocationRead])
async def list_locations(
    db: AsyncSession = Depends(get_db),
    _: object = Depends(get_current_active_user),
):
    result = await db.execute(select(Location).order_by(Location.id))
    return result.scalars().all()


@router.post("", response_model=LocationRead, status_code=status.HTTP_201_CREATED)
async def create_location(
    payload: LocationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    if payload.parent_id is not None and await db.get(Location, payload.parent_id) is None:
        raise HTTPException(status_code=400, detail="Üst konum bulunamadı")

    # "Yaz & seç" combo'ları aynı pencerede yeni konum oluşturabilir; ikiz kayıt engelle.
    dupe = await db.execute(
        select(Location).where(Location.name == payload.name, Location.kind == payload.kind)
    )
    if dupe.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Bu ad ve türde bir konum zaten var")

    location = Location(**payload.model_dump())
    db.add(location)
    await db.flush()
    db.add(AuditLog(
        user_id=current_user.id, action="location.created", entity_type="location",
        entity_id=location.id, details={"name": location.name, "kind": location.kind},
    ))
    await db.commit()
    await db.refresh(location)
    return location