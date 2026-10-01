"""Kullanıcıya özel notlar / kişisel plan maddeleri API.

Her üye yalnızca kendi notlarını görür; başkasının notuna erişim 404 döner
(varlık sızıntısı olmaması için 403 yerine 404).
"""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user
from app.db.session import get_db
from app.models.note import Note, NoteKind
from app.models.user import User
from app.schemas.note import NoteCreate, NoteRead, NoteUpdate

router = APIRouter(prefix="/notes", tags=["Notes"])


async def _get_own_note(note_id: int, user: User, db: AsyncSession) -> Note:
    """Kullanıcının kendi notunu getir; başkasının notu görünmez (404)."""
    note = await db.get(Note, note_id)
    if note is None or note.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not bulunamadı")
    return note


@router.get("", response_model=list[NoteRead])
async def list_notes(
    kind: NoteKind | None = Query(None, description="note veya plan filtresi"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_active_user),
):
    """Giriş yapmış kullanıcının kendi notları (en son güncellenen üstte)."""
    query = select(Note).where(Note.user_id == user.id)
    if kind is not None:
        query = query.where(Note.kind == kind)
    query = query.order_by(Note.updated_at.desc(), Note.id.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("", response_model=NoteRead, status_code=status.HTTP_201_CREATED)
async def create_note(
    payload: NoteCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_active_user),
):
    """Yeni not / plan maddesi oluştur (her üye sınırsız, kendi adına)."""
    note = Note(**payload.model_dump(), user_id=user.id)
    db.add(note)
    await db.commit()
    await db.refresh(note)
    return note


@router.put("/{note_id}", response_model=NoteRead)
async def update_note(
    note_id: int,
    payload: NoteUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_active_user),
):
    """Kendi notunu güncelle (parçalı: gönderilen alanlar değişir)."""
    note = await _get_own_note(note_id, user, db)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(note, key, value)
    await db.commit()
    await db.refresh(note)
    return note


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_note(
    note_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_active_user),
):
    """Kendi notunu sil."""
    note = await _get_own_note(note_id, user, db)
    await db.delete(note)
    await db.commit()