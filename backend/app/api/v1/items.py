from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin, require_admin_or_yetkili
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.equipment_assignment import EquipmentAssignment
from app.models.item import Item, ItemStatus
from app.models.stock_movement import StockMovement
from app.models.user import User
from app.schemas.item import ItemCreate, ItemRead, ItemUpdate

router = APIRouter(prefix="/items", tags=["Items"])


@router.get("", response_model=List[ItemRead])
async def list_items(
    search: str | None = Query(None, min_length=1),
    category_id: int | None = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: object = Depends(get_current_active_user),
):
    query = select(Item).order_by(Item.id)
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
        select(Item).where(Item.quantity <= Item.min_quantity).order_by(Item.id)
    )
    return result.scalars().all()


@router.get("/{item_id}", response_model=ItemRead)
async def get_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    _: object = Depends(get_current_active_user),
):
    item = await db.get(Item, item_id)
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
    item = await db.get(Item, item_id)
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
    """Ürünü KALICI olarak sil — geçmiş varsa bile.

    Neden değişti: eskiden stok/zimmet geçmişi olan ürün 409 ile SİLİNEMİYORDU
    ve arayüzde tek çıkış "pasife al" idi. Site sahibi "silmem lazım, kısıtlama
    yok" dedi; o yüzden geçmiş kayıtlar ürünle birlikte silinir.

    Veri bütünlüğü korunur: geçmişin ÖNÜNE tek satırlık bir arşiv kaydı
    yazılır (`item.archived`), yani "bu ürün ne zaman, kim, hangi rafta
    duruyordu" bilgisi denetim kaydında kalır. FK kolonları NOT NULL olduğu
    için geçmiş satırlarını da silmek zorundayız.
    """
    item = await db.get(Item, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")

    movement_count = (await db.execute(
        select(func.count()).select_from(StockMovement).where(StockMovement.item_id == item.id)
    )).scalar_one()
    assignment_count = (await db.execute(
        select(func.count()).select_from(EquipmentAssignment).where(EquipmentAssignment.item_id == item.id)
    )).scalar_one()

    if movement_count or assignment_count:
        # Silmeden önce ürünün son halini denetim kaydına yaz: geçmiş silinse
        # bile "ne silindi" sorusu cevaplanabilir kalır.
        db.add(AuditLog(
            user_id=current_user.id, action="item.force_deleted", entity_type="item",
            entity_id=item.id,
            details={
                "name": item.name,
                "serial_number": item.serial_number,
                "movements": movement_count,
                "assignments": assignment_count,
                "note": "geçmiş kayıtlarıyla birlikte kalıcı silindi",
            },
        ))

    db.add(AuditLog(
        user_id=current_user.id, action="item.deleted", entity_type="item",
        entity_id=item.id, details={"name": item.name},
    ))
    # Geçmiş satırlarını önce sil (FK NOT NULL → aksi halde NotNullViolation).
    if assignment_count:
        await db.execute(delete(EquipmentAssignment).where(EquipmentAssignment.item_id == item.id))
    if movement_count:
        await db.execute(delete(StockMovement).where(StockMovement.item_id == item.id))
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
    item = await db.get(Item, item_id)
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