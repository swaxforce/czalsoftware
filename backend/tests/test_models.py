import pytest
from app.models import User, UserRole
from app.db.base import Base


def test_user_model_imports():
    assert User is not None
    assert UserRole is not None


def test_user_role_enum():
    assert UserRole.ADMIN == "admin"
    assert UserRole.YETKILI == "yetkili"
    assert UserRole.COMEZ == "çömez"


def test_user_table_columns():
    columns = {c.name for c in User.__table__.columns}
    expected = {
        "id", "username", "email", "password_hash", "role", "created_at",
        "category", "active", "grade", "team_role", "project_association",
        "full_name", "phone",
    }
    assert columns == expected


def test_base_metadata_contains_users():
    assert "users" in Base.metadata.tables