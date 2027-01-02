from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel


class AuditLogRead(BaseModel):
    id: int
    user_id: Optional[int]
    action: str
    entity_type: str
    entity_id: Optional[int]
    reason: Optional[str]
    details: Optional[dict[str, Any]]
    timestamp: datetime

    model_config = {"from_attributes": True}
