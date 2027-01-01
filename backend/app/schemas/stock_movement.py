from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.models.stock_movement import StockMovementType


class StockMovementCreate(BaseModel):
    item_id: int | None = Field(None, gt=0)
    movement_type: StockMovementType
    quantity: int = Field(..., ge=0)
    reason: str = Field(..., min_length=1, max_length=500)
    client_key: str | None = Field(None, min_length=8, max_length=64)

    @model_validator(mode="after")
    def validate_quantity(self):
        if self.movement_type is not StockMovementType.ADJUSTMENT and self.quantity == 0:
            raise ValueError("Giriş ve çıkış miktarı sıfırdan büyük olmalıdır")
        return self


class StockMovementRead(BaseModel):
    id: int
    item_id: int
    user_id: int
    movement_type: StockMovementType
    quantity: int
    previous_quantity: int
    new_quantity: int
    reason: str
    timestamp: datetime

    model_config = {"from_attributes": True}
