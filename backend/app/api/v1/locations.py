from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin_or_yetkili
from app.db.session import get_db
from app.models.location import Location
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
    _: object = Depends(require_admin_or_yetkili),
):
    if payload.parent_id is not None and await db.get(Location, payload.parent_id) is None:
        raise HTTPException(status_code=400, detail="Üst konum bulunamadı")
    location = Location(**payload.model_dump())
    db.add(location)
    await db.commit()
    await db.refresh(location)
    return location