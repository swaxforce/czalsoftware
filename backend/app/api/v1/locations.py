from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin, require_admin_or_yetkili
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.item import Item
from app.models.location import Location
from app.models.user import User
from app.schemas.location import LocationCreate, LocationMoveItems, LocationRead, LocationUpdate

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


@router.put("/{location_id}", response_model=LocationRead)
async def update_location(
    location_id: int,
    payload: LocationUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Raf/oda düzenle. Ad değişince ikiz kayıt engellenir (aynı ad+tür)."""
    location = await db.get(Location, location_id)
    if location is None:
        raise HTTPException(status_code=404, detail="Konum bulunamadı")

    data = payload.model_dump(exclude_none=True)
    new_name = data.get("name", location.name)
    new_kind = data.get("kind", location.kind)
    if (new_name, new_kind) != (location.name, location.kind):
        clash = await db.execute(
            select(Location).where(
                Location.name == new_name, Location.kind == new_kind, Location.id != location_id
            )
        )
        if clash.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="Bu ad ve türde bir konum zaten var")

    for key, value in data.items():
        setattr(location, key, value)
    db.add(AuditLog(
        user_id=current_user.id, action="location.updated", entity_type="location",
        entity_id=location.id, details={"name": location.name, "kind": location.kind},
    ))
    await db.commit()
    await db.refresh(location)
    return location


@router.post("/{location_id}/move-items", response_model=dict)
async def move_items_to_another_shelf(
    location_id: int,
    payload: LocationMoveItems,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Bu raftaki ürünleri başka bir rafa TAŞI (raf silmek için gerekli).

    Kullanıcı: "raf silemiyorum ürün var diye başka raflara taşıma da ekle".
    Ürünler tek tek silinmez — sadece konumları değişir, stok geçmişi ve
    zimmet kayıtları bozulmaz. Hedef rafa geçiş `location.move` denetim
    kaydına yazılır.
    """
    kaynak = await db.get(Location, location_id)
    if kaynak is None:
        raise HTTPException(status_code=404, detail="Raf bulunamadı")
    if payload.target_location_id == location_id:
        raise HTTPException(status_code=400, detail="Hedef raf kaynak rafla aynı")

    hedef = await db.get(Location, payload.target_location_id)
    if hedef is None:
        raise HTTPException(status_code=404, detail="Hedef raf bulunamadı")
    if hedef.parent_id is not None and hedef.parent_id == location_id:
        raise HTTPException(status_code=400, detail="Bir konumu kendi alt konumuna taşıyamazsın")

    sayi = (await db.execute(
        select(func.count()).where(Item.location_id == location_id)
    )).scalar_one()
    await db.execute(
        update(Item).where(Item.location_id == location_id).values(location_id=payload.target_location_id)
    )
    db.add(AuditLog(
        user_id=current_user.id, action="location.items_moved", entity_type="location",
        entity_id=location_id,
        details={"from": kaynak.name, "to": hedef.name, "items": sayi},
    ))
    await db.commit()
    return {"moved": sayi, "to": hedef.name, "to_id": hedef.id}


@router.delete("/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_location(
    location_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Raf/oda sil. İçinde ürün varsa veya alt konum varsa ENGELLENİR (409).

    Kullanıcı: "her şey silinebilsin çünkü belki silmem gerekebilir" — ama
    silme ürünleri de kayıpsız bırakmamalı. Bu yüzden önce taşımayı öneren
    bir mesaj dönüyor; kullanıcı ürünleri başka rafa aldıktan sonra silebiliyor.
    """
    location = await db.get(Location, location_id)
    if location is None:
        raise HTTPException(status_code=404, detail="Konum bulunamadı")

    children = await db.execute(select(func.count()).where(Location.parent_id == location_id))
    if children.scalar_one():
        raise HTTPException(
            status_code=409,
            detail="Bu konumun altında başka konumlar var. Önce alt konumları silin veya taşıyın.",
        )

    products = await db.execute(
        select(func.count()).where(Item.location_id == location_id)
    )
    product_count = products.scalar_one()
    if product_count:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Bu konumda {product_count} ürün var. Ürünleri başka bir rafa taşıyıp "
                "tekrar deneyin — bu konum silinince stok kaydı boşa düşerdi."
            ),
        )

    await db.delete(location)
    db.add(AuditLog(
        user_id=current_user.id, action="location.deleted", entity_type="location",
        entity_id=location_id, details={"name": location.name, "kind": location.kind},
    ))
    await db.commit()
    return None