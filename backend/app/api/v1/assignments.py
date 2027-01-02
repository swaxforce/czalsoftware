from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin_or_yetkili
from app.db.session import get_db
from app.models.audit_log import AuditLog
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
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Zimmet listesi — IDOR korumasi: junior yalnizca kendi zimmetini gorur.

    Staff (admin/senior) filtrelerle tum kayitlari listeleyebilir; junior
    `user_id`/`item_id` ile baskasinin kaydini cekemez (kendi id'sine zorlanir).
    """
    from app.models.user import UserRole

    query = select(EquipmentAssignment).order_by(EquipmentAssignment.assigned_at.desc())
    if current_user.role == UserRole.ADMIN or current_user.role == UserRole.SENIOR:
        if item_id is not None:
            query = query.where(EquipmentAssignment.item_id == item_id)
        if user_id is not None:
            query = query.where(EquipmentAssignment.user_id == user_id)
    else:
        query = query.where(EquipmentAssignment.user_id == current_user.id)
        if item_id is not None:
            query = query.where(EquipmentAssignment.item_id == item_id)
    if active_only:
        query = query.where(EquipmentAssignment.returned_at.is_(None))
    return (await db.execute(query.limit(limit).offset(offset))).scalars().all()


@router.post("/items/{item_id}", response_model=AssignmentRead, status_code=status.HTTP_201_CREATED)
async def assign_item(
    item_id: int,
    payload: AssignmentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    item = (await db.execute(select(Item).where(Item.id == item_id, Item.archived_at.is_(None)).with_for_update())).scalar_one_or_none()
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
        quantity=payload.quantity, notes=payload.notes, due_date=payload.due_date,
    )
    db.add(assignment)
    await db.flush()
    db.add(AuditLog(
        user_id=current_user.id, action="assignment.created", entity_type="assignment",
        entity_id=assignment.id,
        details={"item_id": item.id, "user_id": recipient.id, "quantity": payload.quantity},
    ))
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
    current_user: User = Depends(get_current_active_user),
):
    from app.models.user import UserRole

    query = (
        select(EquipmentAssignment)
        .where(EquipmentAssignment.item_id == item_id)
        .order_by(EquipmentAssignment.assigned_at.desc())
    )
    if current_user.role not in (UserRole.ADMIN, UserRole.SENIOR):
        query = query.where(EquipmentAssignment.user_id == current_user.id)
    return (await db.execute(query)).scalars().all()


@router.post("/{assignment_id}/return", response_model=AssignmentRead)
async def return_item(
    assignment_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
    payload: AssignmentReturn | None = None,
):
    """Zimmet iadesi (staff). Govde gondermek zorunlu degil; gonderilmezse kalan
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
    db.add(AuditLog(
        user_id=current_user.id, action="assignment.returned", entity_type="assignment",
        entity_id=assignment.id,
        details={"item_id": item.id, "user_id": assignment.user_id, "returned": returned},
    ))
    await db.commit()
    await db.refresh(assignment)
    return assignment
