from datetime import date, datetime
from pydantic import BaseModel, Field


class AssignmentCreate(BaseModel):
    user_id: int = Field(..., ge=1)
    quantity: int = Field(..., ge=1)
    notes: str | None = Field(None, max_length=500)
    due_date: date | None = Field(
        None, description="Opsiyonel iade tarihi; geciken zimmette uyarı gösterilir."
    )


class AssignmentReturn(BaseModel):
    quantity: int | None = Field(None, ge=1)


class AssignmentRead(BaseModel):
    id: int
    item_id: int
    user_id: int
    assigned_by_id: int
    quantity: int
    returned_quantity: int
    notes: str | None
    due_date: date | None
    assigned_at: datetime
    returned_at: datetime | None

    model_config = {"from_attributes": True}
