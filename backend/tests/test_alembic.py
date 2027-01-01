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
    # 26: users.must_change_password.
    assert len(revisions) == 26

    # En son revision: eski ortak sifreden cikis.
    assert revisions[0].revision == "r6s7t8u9v0w1"
    icerik_revision = next(r for r in revisions if r.revision == "q5r6s7t8u9v0")
    assert "site_contents" in icerik_revision.doc

    # Onceki head: e-posta dogrulama tablosu ve kolonu.
    verify_revision = next(r for r in revisions if r.revision == "p4q5r6s7t8u9")
    assert "email_verification_tokens" in verify_revision.doc
    assert "email_verified" in verify_revision.doc

    ozel_revision = next(r for r in revisions if r.revision == "o3p4q5r6s7t8")
    assert "private_messages" in ozel_revision.doc

    onceki = next(r for r in revisions if r.revision == "n2o3p4q5r6s7")
    assert "team_messages" in onceki.doc
    assert "pinned_until" in onceki.doc

    # Vitrin model yukleme (showroom_models).
    vitrin_revision = next(r for r in revisions if r.revision == "m1n2o3p4q5r6")
    assert "showroom_models" in vitrin_revision.doc

    # Onceki head: ekip uyeligi + sohbet sabitleme.
    takim_revision = next(r for r in revisions if r.revision == "k7l8m9n0o1p2")
    assert "team_members" in takim_revision.doc
    assert "pinned_until" in takim_revision.doc

    # Onceki head: sifre sifirlama jetonlari ("sifremi unuttum").
    reset_revision = next(r for r in revisions if r.revision == "j6a7b8c9d0e1")
    assert "sifre sifirlama" in reset_revision.doc.lower()
    # Onceki head: kod arsivine gorsel (image_url) alani.
    code_image_revision = next(r for r in revisions if r.revision == "i5e6f7a8b901")
    assert "image_url" in code_image_revision.doc
    avatar_revision = next(r for r in revisions if r.revision == "h4c5d6e7f809")
    assert "avatar_url" in avatar_revision.doc
    role_revision = next(r for r in revisions if r.revision == "c3d4e5f6a7b8")
    assert "junior" in role_revision.doc and "senior" in role_revision.doc
    club_revision = next(r for r in revisions if r.revision == "a9f1e2d3c4b5")
    assert "club_plans" in club_revision.doc and "teams" in club_revision.doc
    notes_revision = next(r for r in revisions if r.revision == "d1e2f3a4b5c6")
    assert "notlar" in notes_revision.doc.lower()
    owner_revision = next(r for r in revisions if r.revision == "e2f3a4b5c6d7")
    assert "owner" in owner_revision.doc.lower()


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