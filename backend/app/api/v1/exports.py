import csv
import io
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin_or_yetkili
from app.db.session import get_db
from app.models.category import Category
from app.models.equipment_assignment import EquipmentAssignment
from app.models.item import Item
from app.models.stock_movement import StockMovement
from app.models.user import User

router = APIRouter(prefix="/exports", tags=["Exports"])


async def _csv_response(headers: list[str], rows: list[list[object]], filename: str):
    stream = io.StringIO(newline="")
    stream.write("\ufeff")  # Excel detects UTF-8 Turkish text reliably.
    writer = csv.writer(stream)
    writer.writerow([_csv_cell(h) for h in headers])
    writer.writerows([[_csv_cell(v) for v in row] for row in rows])
    stream.seek(0)
    return StreamingResponse(
        iter([stream.getvalue().encode("utf-8")]), media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _csv_cell(value: object) -> object:
    """Excel formül enjeksiyonuna karşı koruma.

    Hücre metni =, +, -, @, sekme veya CR ile başlıyorsa (veya başta boşluk
    varsa) başına tek tırnak eklenir; böylece indirilen CSV formül olarak çalışmaz.
    """
    if isinstance(value, str) and (
        value[:1] in ("=", "+", "-", "@", "\t", "\r")
        or value.lstrip()[:1] in ("=", "+", "-", "@")
    ):
        return "'" + value
    return value


@router.get("/{dataset}.csv")
async def export_dataset(
    dataset: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    if dataset == "members" and current_user.role.value not in ("admin", "senior"):
        # Üye listesinde e-posta gibi hassas alanlar var; junior indiremez.
        raise HTTPException(status_code=403, detail="Üye listesini indirme yetkin yok")
    if dataset == "inventory":
        values = (await db.execute(select(Item).where(Item.archived_at.is_(None)).order_by(Item.id))).scalars().all()
        return await _csv_response(["ID", "Ad", "Seri No", "Durum", "Miktar", "Minimum", "Kategori", "Konum"],
            [[x.id, x.name, x.serial_number or "", x.status.value, x.quantity, x.min_quantity, x.category_id or "", x.location_id or ""] for x in values], "envanter.csv")
    if dataset == "movements":
        values = (await db.execute(select(StockMovement).order_by(StockMovement.timestamp.desc()))).scalars().all()
        return await _csv_response(["ID", "Ürün", "Kullanıcı", "Tür", "Miktar", "Önceki", "Yeni", "Neden", "Tarih"],
            [[x.id, x.item_id, x.user_id, x.movement_type.value, x.quantity, x.previous_quantity, x.new_quantity, x.reason, x.timestamp.isoformat()] for x in values], "stok-hareketleri.csv")
    if dataset == "members":
        values = (await db.execute(select(User).order_by(User.id))).scalars().all()
        return await _csv_response(["ID", "Kullanıcı adı", "E-posta", "Rol", "Kategori", "Aktif"],
            [[x.id, x.username, x.email, x.role.value, x.category.value, "Evet" if x.active else "Hayır"] for x in values], "uyeler.csv")
    if dataset == "categories":
        values = (await db.execute(select(Category).order_by(Category.name))).scalars().all()
        return await _csv_response(["ID", "Kategori", "Açıklama"],
            [[x.id, x.name, x.description or ""] for x in values], "kategoriler.csv")
    raise HTTPException(status_code=404, detail="Bilinmeyen dışa aktarma türü")
