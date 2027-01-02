from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin_or_yetkili
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.item import Item
from app.models.stock_movement import StockMovement, StockMovementType
from app.models.user import User
from app.schemas.stock_movement import StockMovementCreate, StockMovementRead

router = APIRouter(prefix="/stock-movements", tags=["Stock Movements"])
item_router = APIRouter(prefix="/items", tags=["Stock Movements"])


@router.post("", response_model=StockMovementRead, status_code=status.HTTP_201_CREATED)
async def create_stock_movement(
    payload: StockMovementCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    if payload.item_id is None:
        raise HTTPException(status_code=422, detail="item_id gereklidir")
    return await _create_movement(payload.item_id, payload, db, current_user)


@router.post(
    "/items/{item_id}", response_model=StockMovementRead, status_code=status.HTTP_201_CREATED
)
async def create_item_stock_movement(
    item_id: int,
    payload: StockMovementCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    return await _create_movement(item_id, payload, db, current_user)


@item_router.post(
    "/{item_id}/stock-movements",
    response_model=StockMovementRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_item_stock_movement_alias(
    item_id: int,
    payload: StockMovementCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    return await _create_movement(item_id, payload, db, current_user)


async def _create_movement(
    item_id: int, payload: StockMovementCreate, db: AsyncSession, current_user: User
):
    result = await db.execute(
        select(Item).where(Item.id == item_id, Item.archived_at.is_(None)).with_for_update()
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")

    # Ürün satırı kilitliyken bakılır: aynı onayın iki isteği sıraya girer,
    # ikincisi stoğa dokunmadan ilkinin sonucunu alır.
    if payload.client_key:
        onceki = (
            await db.execute(
                select(StockMovement).where(StockMovement.client_key == payload.client_key)
            )
        ).scalar_one_or_none()
        if onceki is not None:
            _ayni_istek_mi(onceki, item_id, payload, current_user)
            return onceki

    previous_quantity = item.quantity
    if payload.movement_type is StockMovementType.STOCK_IN:
        new_quantity = previous_quantity + payload.quantity
    elif payload.movement_type is StockMovementType.STOCK_OUT:
        if payload.quantity > previous_quantity:
            raise HTTPException(status_code=400, detail="Stok miktarı yetersiz")
        new_quantity = previous_quantity - payload.quantity
    else:
        # An adjustment quantity is the new absolute stock level.
        new_quantity = payload.quantity

    item.quantity = new_quantity
    movement = StockMovement(
        item_id=item.id,
        user_id=current_user.id,
        movement_type=payload.movement_type,
        quantity=payload.quantity,
        previous_quantity=previous_quantity,
        new_quantity=new_quantity,
        reason=payload.reason,
        client_key=payload.client_key,
    )
    db.add(movement)
    db.add(
        AuditLog(
            user_id=current_user.id,
            action="stock_movement.created",
            entity_type="stock_movement",
            reason=payload.reason,
            details={
                "item_id": item.id,
                "movement_type": payload.movement_type.value,
                "quantity": payload.quantity,
                "previous_quantity": previous_quantity,
                "new_quantity": new_quantity,
            },
        )
    )
    try:
        await db.commit()
    except IntegrityError as exc:
        # Aynı anahtar aynı anda başka bir ürün için yazıldı.
        await db.rollback()
        raise HTTPException(status_code=409, detail=_ANAHTAR_KULLANILDI) from exc
    await db.refresh(movement)
    return movement


_ANAHTAR_KULLANILDI = "Bu işlem anahtarı başka bir harekette kullanıldı"


def _ayni_istek_mi(
    onceki: StockMovement, item_id: int, payload: StockMovementCreate, user: User
) -> None:
    """Anahtar başka bir hareketinse 409: yanlış ürün "düşürüldü" görünmesin."""
    if (
        onceki.item_id != item_id
        or onceki.user_id != user.id
        or onceki.movement_type is not payload.movement_type
        or onceki.quantity != payload.quantity
    ):
        raise HTTPException(status_code=409, detail=_ANAHTAR_KULLANILDI)


@router.get("", response_model=List[StockMovementRead])
async def list_stock_movements(
    item_id: int | None = Query(None, ge=1),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    query = select(StockMovement).order_by(StockMovement.timestamp.desc(), StockMovement.id.desc())
    if item_id is not None:
        query = query.where(StockMovement.item_id == item_id)
    result = await db.execute(query.limit(limit).offset(offset))
    return result.scalars().all()
