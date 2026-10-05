from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin, require_staff
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.user import User
from app.schemas.audit_log import AuditLogRead

router = APIRouter(prefix="/audit-logs", tags=["Audit Logs"])


@router.get("", response_model=List[AuditLogRead])
async def list_audit_logs(
    item_id: int | None = Query(None, ge=1),
    action: str | None = Query(None, min_length=1),
    limit: int = Query(100, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    # Denetim kayıtları yetki duyarlıdır: junior göremez (403).
    _: User = Depends(require_staff),
):
    query = select(AuditLog).order_by(AuditLog.timestamp.desc(), AuditLog.id.desc()).limit(limit)
    if item_id is not None:
        query = query.where(
            (AuditLog.entity_id == item_id)
            | (AuditLog.details["item_id"].as_integer() == item_id)
        )
    if action:
        query = query.where(AuditLog.action == action)
    result = await db.execute(query)
    return result.scalars().all()


@router.delete("/{log_id}", status_code=204)
async def delete_audit_log(
    log_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Tek denetim kaydını sil (yalnız admin)."""
    log = await db.get(AuditLog, log_id)
    if log is None:
        raise HTTPException(status_code=404, detail="Kayıt bulunamadı")
    await db.delete(log)
    await db.commit()
    return None


@router.delete("", status_code=204)
async def clear_audit_logs(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Tüm denetim kayıtlarını toplu sil (yalnız admin)."""
    await db.execute(delete(AuditLog))
    await db.commit()
    return None
