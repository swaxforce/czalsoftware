import pytest
import os
from alembic.config import Config
from alembic.script import ScriptDirectory


def test_alembic_config_loads():
    config = Config("alembic.ini")
    assert config.get_main_option("script_location") == "alembic"


def test_alembic_script_directory():
    config = Config("alembic.ini")
    script = ScriptDirectory.from_config(config)
    revisions = list(script.walk_revisions())
    assert len(revisions) == 8
    assert revisions[0].revision == "b8c9d0e1f234"
    assert revisions[0].doc == "add quantity-aware equipment assignments"


def test_migration_sql_generates():
    config = Config("alembic.ini")
    config.set_main_option("sqlalchemy.url", "postgresql+psycopg://postgres:postgres@localhost:5432/test")
    from alembic import command
    from io import StringIO
    import sys
    
    old_stdout = sys.stdout
    sys.stdout = buffer = StringIO()
    try:
        command.upgrade(config, "head", sql=True)
    finally:
        sys.stdout = old_stdout
    
    output = buffer.getvalue()
    assert "CREATE TABLE users" in output
    assert "username" in output
    assert "email" in output
    assert "password_hash" in output
    assert "role" in output
    assert "created_at" in output
    assert "userrole" in output
    assert "CREATE TABLE categories" in output
    assert "CREATE TABLE items" in output
    assert "CREATE TABLE locations" in output
    assert "location_id" in output