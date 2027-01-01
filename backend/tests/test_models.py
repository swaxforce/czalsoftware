import pytest
from app.models import User, UserRole
from app.db.base import Base


def test_user_model_imports():
    assert User is not None
    assert UserRole is not None


def test_user_role_enum():
    assert UserRole.ADMIN == "admin"
    assert UserRole.SENIOR == "senior"
    assert UserRole.JUNIOR == "junior"
    # Eski rol adlari kaldirildi
    assert not hasattr(UserRole, "COMEZ")
    assert not hasattr(UserRole, "YETKILI")


def test_role_column_stores_lowercase_values():
    """DB'de enum isimleri (ADMIN) degil, kucuk harfli degerler saklanmali."""
    role_column = User.__table__.c.role
    assert role_column.type.native_enum is False
    assert set(role_column.type.enums) == {"admin", "senior", "junior"}


def test_user_table_columns():
    columns = {c.name for c in User.__table__.columns}
    expected = {
        "id", "username", "email", "password_hash", "role", "created_at",
        "category", "active", "email_verified", "must_change_password", "is_owner", "grade", "team_role",
        "project_association", "full_name", "phone", "avatar_url",
    }
    assert columns == expected


def test_owner_column_defaults_to_false():
    """Kurucu (owner) işareti varsayılan olarak kapalıdır; yalnızca bootstrap açar."""
    column = User.__table__.c.is_owner
    assert column.default is not None
    assert column.default.arg is False
    assert column.nullable is False


def test_base_metadata_contains_users():
    assert "users" in Base.metadata.tables