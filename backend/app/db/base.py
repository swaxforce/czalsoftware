from datetime import datetime, timezone

from sqlalchemy.orm import DeclarativeBase


def utcnow() -> datetime:
    """ORM tarafinda uretilen UTC zaman damgasi.

    `server_default=func.now()` yalnizca DDL uretir; ORM INSERT sirasinda
    kolon icin deger GONDERILMEZ. Bulut Postgres (Neon) tablolarinda bu
    kolonlarin DB seviyesinde varsayilani olmadigi icin her INSERT
    "null value in column created_at violates not-null constraint"
    (NotNullViolation) hatasiyla patliyordu. Bu yuzden degeri ORM
    tarafinda da uretiyoruz; boylece DB varsayilani olmasa bile kayit
    basarili olur.
    """
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


__all__ = ["Base", "utcnow"]