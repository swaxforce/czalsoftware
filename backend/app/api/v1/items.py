from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin, require_admin_or_yetkili
from app.db.base import utcnow
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.chat import LoanRequest, LoanStatus, MaintenanceLog
from app.models.equipment_assignment import EquipmentAssignment
from app.models.item import Item, ItemStatus
from app.models.stock_movement import StockMovement
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.item import ItemCreate, ItemRead, ItemUpdate

router = APIRouter(prefix="/items", tags=["Items"])


async def stoktaki(db: AsyncSession, item_id: int) -> Item | None:
    """Silinmemiş ürün; silinmişse (`archived_at`) None."""
    item = await db.get(Item, item_id)
    return item if item is not None and item.archived_at is None else None


@router.get("", response_model=List[ItemRead])
async def list_items(
    search: str | None = Query(None, min_length=1),
    category_id: int | None = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: object = Depends(get_current_active_user),
):
    query = select(Item).where(Item.archived_at.is_(None)).order_by(Item.id)
    if search:
        query = query.where(
            or_(Item.name.ilike(f"%{search}%"), Item.serial_number.ilike(f"%{search}%"))
        )
    if category_id is not None:
        query = query.where(Item.category_id == category_id)
    result = await db.execute(query.limit(limit).offset(offset))
    return result.scalars().all()


@router.post("", response_model=ItemRead, status_code=status.HTTP_201_CREATED)
async def create_item(
    payload: ItemCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    item = Item(**payload.model_dump())
    db.add(item)
    try:
        await db.flush()
        db.add(AuditLog(
            user_id=current_user.id, action="item.created", entity_type="item",
            entity_id=item.id, details={"name": item.name},
        ))
        await db.commit()
        await db.refresh(item)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=400, detail="Seri numarası zaten kullanılıyor")
    return item


@router.get("/low-stock", response_model=List[ItemRead])
async def list_low_stock_items(
    db: AsyncSession = Depends(get_db),
    _: object = Depends(get_current_active_user),
):
    result = await db.execute(
        select(Item)
        .where(Item.archived_at.is_(None), Item.quantity <= Item.min_quantity)
        .order_by(Item.id)
    )
    return result.scalars().all()


@router.get("/{item_id}", response_model=ItemRead)
async def get_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    _: object = Depends(get_current_active_user),
):
    item = await stoktaki(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    return item


@router.put("/{item_id}", response_model=ItemRead)
async def update_item(
    item_id: int,
    payload: ItemUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    item = await stoktaki(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    changes = payload.model_dump(exclude_unset=True)
    for key, value in changes.items():
        setattr(item, key, value)
    db.add(AuditLog(
        user_id=current_user.id, action="item.updated", entity_type="item",
        entity_id=item.id, details={"changes": changes},
    ))
    try:
        await db.commit()
        await db.refresh(item)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=400, detail="Seri numarası zaten kullanılıyor")
    return item


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    # Silme kritik/kurtarılamaz bir işlem olduğu için sadece admin onaylayabilir.
    current_user: User = Depends(require_admin),
):
    """Ürünü stoktan sil.

    Geçmişi olmayan ürün tamamen silinir. Stok hareketi, ödünç ya da bakım
    kaydı olan ürün listelerden kalkar ama kayıtları bozulmaz (`archived_at`).
    Biri hâlâ elinde tutuyorsa 409: önce iade alınır.
    """
    item = (await db.execute(
        select(Item).where(Item.id == item_id, Item.archived_at.is_(None)).with_for_update()
    )).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")

    zimmette = (await db.execute(
        select(func.count()).select_from(EquipmentAssignment).where(
            EquipmentAssignment.item_id == item.id, EquipmentAssignment.returned_at.is_(None)
        )
    )).scalar_one()
    if zimmette:
        raise HTTPException(
            status_code=409,
            detail=f"Bu ürün şu an zimmette ({zimmette} kayıt). Önce iade al, sonra sil.",
        )

    gecmis = {
        ad: (await db.execute(
            select(func.count()).select_from(model).where(model.item_id == item.id)
        )).scalar_one()
        for ad, model in (
            ("movements", StockMovement), ("assignments", EquipmentAssignment),
            ("loans", LoanRequest), ("maintenance", MaintenanceLog), ("transactions", Transaction),
        )
    }
    if any(gecmis.values()):
        simdi = utcnow()
        db.add(AuditLog(
            user_id=current_user.id, action="item.archived", entity_type="item",
            entity_id=item.id,
            details={
                "name": item.name, "serial_number": item.serial_number,
                "quantity": item.quantity, "category_id": item.category_id,
                "location_id": item.location_id, **gecmis,
            },
        ))
        item.archived_at = simdi
        # Seri numarası, raf ve kategori boşa çıkar: yenisi aynı numarayla
        # eklenebilir, raf "içinde ürün var" diye takılmaz.
        item.serial_number = item.location_id = item.category_id = item.holder_id = None
        await db.execute(
            update(LoanRequest)
            .where(LoanRequest.item_id == item.id, LoanRequest.status == LoanStatus.PENDING)
            .values(
                status=LoanStatus.REJECTED, decided_by_id=current_user.id, decided_at=simdi,
                decision_note="Ürün stoktan kaldırıldı",
            )
        )
        await db.execute(
            update(MaintenanceLog)
            .where(MaintenanceLog.item_id == item.id, MaintenanceLog.resolved.is_(False))
            .values(resolved=True, resolved_at=simdi)
        )
    else:
        db.add(AuditLog(
            user_id=current_user.id, action="item.deleted", entity_type="item",
            entity_id=item.id, details={"name": item.name},
        ))
        await db.delete(item)
    await db.commit()


@router.post("/{item_id}/deactivate", response_model=ItemRead)
async def deactivate_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Gecmisi olan urun silinemez (409); bunun yerine 'Kullanım dışı' yapilir.

    409 hata mesajinin onerdigi resmi yol budur; envanterde 'Kullanım dışı'
    olarak gorunur ve raporlardan dusulur.
    """
    item = await stoktaki(db, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    item.status = ItemStatus.RETIRED
    db.add(AuditLog(
        user_id=current_user.id, action="item.deactivated", entity_type="item",
        entity_id=item.id, details={"name": item.name},
    ))
    await db.commit()
    await db.refresh(item)
    return item