from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin_or_yetkili
from app.db.session import get_db
from app.models.equipment_assignment import EquipmentAssignment
from app.models.item import Item, ItemStatus
from app.models.user import User
from app.schemas.equipment_assignment import AssignmentCreate, AssignmentRead, AssignmentReturn

router = APIRouter(prefix="/assignments", tags=["Equipment assignments"])
item_router = APIRouter(prefix="/items", tags=["Equipment assignments"])


@router.get("", response_model=List[AssignmentRead])
async def list_assignments(
    item_id: int | None = Query(None, ge=1),
    user_id: int | None = Query(None, ge=1),
    active_only: bool = False,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    query = select(EquipmentAssignment).order_by(EquipmentAssignment.assigned_at.desc())
    if item_id is not None:
        query = query.where(EquipmentAssignment.item_id == item_id)
    if user_id is not None:
        query = query.where(EquipmentAssignment.user_id == user_id)
    if active_only:
        query = query.where(EquipmentAssignment.returned_at.is_(None))
    return (await db.execute(query)).scalars().all()


@router.post("/items/{item_id}", response_model=AssignmentRead, status_code=status.HTTP_201_CREATED)
async def assign_item(
    item_id: int,
    payload: AssignmentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    item = (await db.execute(select(Item).where(Item.id == item_id).with_for_update())).scalar_one_or_none()
    recipient = await db.get(User, payload.user_id)
    if item is None:
        raise HTTPException(404, "Ürün bulunamadı")
    if recipient is None or not recipient.active:
        raise HTTPException(400, "Aktif üye bulunamadı")
    if item.status in (ItemStatus.MAINTENANCE, ItemStatus.RETIRED):
        raise HTTPException(400, "Bakımda veya kullanım dışı ürün zimmetlenemez")
    if payload.quantity > item.quantity:
        raise HTTPException(400, "Zimmet için yeterli stok yok")
    item.quantity -= payload.quantity
    item.status = ItemStatus.IN_USE if item.quantity == 0 else ItemStatus.AVAILABLE
    assignment = EquipmentAssignment(
        item_id=item.id, user_id=recipient.id, assigned_by_id=current_user.id,
        quantity=payload.quantity, notes=payload.notes,
    )
    db.add(assignment)
    await db.commit()
    await db.refresh(assignment)
    return assignment


@item_router.post("/{item_id}/assign", response_model=AssignmentRead, status_code=status.HTTP_201_CREATED)
async def assign_item_alias(
    item_id: int,
    payload: AssignmentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    return await assign_item(item_id, payload, db, current_user)


@item_router.get("/{item_id}/assignments", response_model=List[AssignmentRead])
async def item_assignment_history(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    return (await db.execute(
        select(EquipmentAssignment)
        .where(EquipmentAssignment.item_id == item_id)
        .order_by(EquipmentAssignment.assigned_at.desc())
    )).scalars().all()


@router.post("/{assignment_id}/return", response_model=AssignmentRead)
async def return_item(
    assignment_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
    payload: AssignmentReturn | None = None,
):
    """Zimmet iadesi. Govde gondermek zorunlu degil; gonderilmezse kalan
    miktarin tamami iade edilir (eski istemciler icin geriye uyumluluk)."""
    assignment = (await db.execute(
        select(EquipmentAssignment).where(EquipmentAssignment.id == assignment_id).with_for_update()
    )).scalar_one_or_none()
    if assignment is None:
        raise HTTPException(404, "Zimmet kaydı bulunamadı")
    remaining = assignment.quantity - assignment.returned_quantity
    if remaining <= 0:
        raise HTTPException(400, "Bu zimmet zaten tamamen iade edildi")
    requested = payload.quantity if payload is not None else None
    returned = requested or remaining
    if returned > remaining:
        raise HTTPException(400, "İade miktarı zimmet miktarını aşamaz")
    item = (await db.execute(select(Item).where(Item.id == assignment.item_id).with_for_update())).scalar_one()
    assignment.returned_quantity += returned
    if assignment.returned_quantity == assignment.quantity:
        assignment.returned_at = datetime.now(timezone.utc)
    item.quantity += returned
    if item.status == ItemStatus.IN_USE and item.quantity > 0:
        item.status = ItemStatus.AVAILABLE
    await db.commit()
    await db.refresh(assignment)
    return assignment
