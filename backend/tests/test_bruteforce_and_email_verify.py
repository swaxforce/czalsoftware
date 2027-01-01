"""Kaba kuvvet koruması, UTF-8 bcrypt, güvenlik başlıkları, Brevo ve e-posta doğrulama testleri."""
from datetime import datetime, timedelta, timezone
import re

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, text
from starlette.requests import Request

from app.core import config as config_module
from app.core import mailer as mailer_mod
from app.core.bruteforce import BruteForceGuard, bruteforce_guard, get_client_ip
from app.core.security import get_password_hash, verify_password
from app.db.session import AsyncSessionLocal, engine
from app.main import CRITICAL_TABLES, app
from app.models.audit_log import AuditLog
from app.models.email_verification import EmailVerificationToken
from app.models.user import User


def _client() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


def _fake_request(headers: dict[str, str], client_host: str = "10.0.0.5") -> Request:
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/login",
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
        "client": (client_host, 12345),
    }
    return Request(scope)


# ── Brute-force unit tests ──────────────────────────────────────────────────

def test_bruteforce_progressive_lockout_and_window_expiry():
    now = [1000.0]
    guard = BruteForceGuard(clock=lambda: now[0])

    for _ in range(4):
        assert guard.record_failure("login", "1.2.3.4", "alice") == 0
    assert guard.check_allowed("login", "1.2.3.4", "alice") == 0

    # 5 -> 60s
    assert guard.record_failure("login", "1.2.3.4", "alice") == 60
    assert 59 <= guard.check_allowed("login", "1.2.3.4", "alice") <= 60

    # 8 -> 300s (5m)
    now[0] += 61
    guard.record_failure("login", "1.2.3.4", "alice")  # 6
    guard.record_failure("login", "1.2.3.4", "alice")  # 7
    assert guard.record_failure("login", "1.2.3.4", "alice") == 300
    assert 299 <= guard.check_allowed("login", "1.2.3.4", "alice") <= 300

    # 12 -> 900s (15m)
    now[0] += 301
    for _ in range(3):  # 9, 10, 11
        guard.record_failure("login", "1.2.3.4", "alice")
    assert guard.record_failure("login", "1.2.3.4", "alice") == 900

    # 15+ -> 1800s cap
    for _ in range(4):  # 13, 14, 15, 16
        lock = guard.record_failure("login", "1.2.3.4", "alice")
    assert lock == 1800

    # Success clears counters
    guard.record_success("login", "1.2.3.4", "alice")
    assert guard.check_allowed("login", "1.2.3.4", "alice") == 0

    # Sliding window expiry (15m)
    for _ in range(4):
        assert guard.record_failure("login", "9.9.9.9", "bob") == 0
    now[0] += 901
    assert guard.record_failure("login", "9.9.9.9", "bob") == 0


def test_bruteforce_tracks_ip_identifier_and_pair_independently():
    guard = BruteForceGuard()
    # Same identifier across 5 different IPs
    for i in range(4):
        assert guard.record_failure("login", f"10.0.0.{i}", "victim") == 0
    assert guard.record_failure("login", "10.0.0.99", "victim") == 60
    assert guard.check_allowed("login", "20.20.20.20", "victim") > 0

    guard.reset()
    # Same IP across 5 different identifiers
    for i in range(4):
        assert guard.record_failure("login", "10.0.0.1", f"user{i}") == 0
    assert guard.record_failure("login", "10.0.0.1", "user9") == 60
    assert guard.check_allowed("login", "10.0.0.1", "freshuser") > 0


def test_get_client_ip_priority_and_validation():
    req_cf = _fake_request({
        "CF-Connecting-IP": "203.0.113.10",
        "X-Forwarded-For": "198.51.100.7, 10.0.0.1",
    })
    assert get_client_ip(req_cf) == "203.0.113.10"

    req_xff = _fake_request({
        "CF-Connecting-IP": "not-an-ip-spoof",
        "X-Forwarded-For": "198.51.100.7, 10.0.0.1",
    })
    assert get_client_ip(req_xff) == "198.51.100.7"

    req_fallback = _fake_request({"X-Forwarded-For": "garbage"}, client_host="127.0.0.1")
    assert get_client_ip(req_fallback) == "127.0.0.1"


# ── Brute-force HTTP integration tests ─────────────────────────────────────

@pytest.mark.asyncio
async def test_login_bruteforce_lockout_audit_and_reset_on_success():
    async with _client() as client:
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "lockuser",
                "email": "lockuser@example.com",
                "password": "StrongPass123!",
            },
        )
        assert reg.status_code == 201, reg.text
        uid = reg.json()["id"]
        async with engine.begin() as conn:
            await conn.execute(
                text("UPDATE users SET active = true, email_verified = true WHERE id = :uid"),
                {"uid": uid},
            )

        # 4 wrong tries then valid login resets counter
        for _ in range(4):
            r = await client.post(
                "/api/v1/auth/login",
                data={"username": "lockuser", "password": "WrongPassword1!"},
            )
            assert r.status_code == 401
        ok = await client.post(
            "/api/v1/auth/login",
            data={"username": "lockuser", "password": "StrongPass123!"},
        )
        assert ok.status_code == 200, ok.text

        # 5 consecutive wrong tries lock the account -> 6th returns 429 + Retry-After
        for _ in range(5):
            r = await client.post(
                "/api/v1/auth/login",
                data={"username": "lockuser", "password": "WrongPassword1!"},
            )
            assert r.status_code == 401

        locked = await client.post(
            "/api/v1/auth/login",
            data={"username": "lockuser", "password": "StrongPass123!"},
        )
        assert locked.status_code == 429, locked.text
        assert int(locked.headers["Retry-After"]) >= 1
        assert "tekrar dene" in locked.json()["detail"]

        async with AsyncSessionLocal() as db:
            logs = (
                await db.execute(
                    select(AuditLog).where(AuditLog.action == "auth.login_locked")
                )
            ).scalars().all()
            assert len(logs) >= 1
            assert logs[0].details["ip"]
            assert logs[0].details["retry_after"] == 60


@pytest.mark.asyncio
async def test_unknown_user_login_runs_dummy_password_verify(monkeypatch):
    import app.api.v1.auth as auth_mod

    called = {"count": 0}
    real_verify = auth_mod.verify_password

    def spy_verify(plain, hashed):
        called["count"] += 1
        assert hashed == auth_mod._DUMMY_PASSWORD_HASH
        return real_verify(plain, hashed)

    monkeypatch.setattr(auth_mod, "verify_password", spy_verify)

    async with _client() as client:
        r = await client.post(
            "/api/v1/auth/login",
            data={"username": "nonexistent_user_xyz", "password": "SomePassword1!"},
        )
        assert r.status_code == 401
        assert called["count"] == 1


# ── Security fixes & insecure-defaults tests ───────────────────────────────

def test_utf8_turkish_long_password_bcrypt_safe():
    # Each Turkish char is 2 bytes in UTF-8 -> 120 chars = 240 bytes (> 72 bytes)
    pw = "ğüşıöçĞÜŞİÖÇ" * 10
    hashed = get_password_hash(pw)
    assert verify_password(pw, hashed) is True
    assert verify_password("BaşkaŞifre123!", hashed) is False


@pytest.mark.asyncio
async def test_security_headers_single_csp_and_cors_expose_headers():
    async with _client() as client:
        r = await client.get(
            "/health",
            headers={"Origin": "https://czal-software.onrender.com"},
        )
        assert r.status_code == 200
        csp_values = r.headers.get_list("content-security-policy")
        assert len(csp_values) == 1
        assert "form-action 'self'" in csp_values[0]
        assert r.headers.get("x-permitted-cross-domain-policies") == "none"
        exposed = (r.headers.get("access-control-expose-headers") or "").lower()
        assert "retry-after" in exposed
        assert "x-auth-reason" in exposed


def test_config_rejects_insecure_production_defaults():
    from app.core.config import Settings

    pg_url = "postgresql://user:pass@db.example.com/app"
    # Example placeholder key must be rejected
    with pytest.raises(ValueError):
        Settings(DATABASE_URL=pg_url, SECRET_KEY="your-secret-key-here-change-in-production")
    # Short key must be rejected
    with pytest.raises(ValueError):
        Settings(DATABASE_URL=pg_url, SECRET_KEY="short-secret")
    # 'sqlite' substring in Postgres host must NOT bypass check
    with pytest.raises(ValueError):
        Settings(DATABASE_URL="postgresql://user:pass@sqlite-proxy.example.com/app", SECRET_KEY="secret")
    # Disallowed algorithm
    with pytest.raises(ValueError):
        Settings(ALGORITHM="none")
    # Invalid verification mode
    with pytest.raises(ValueError):
        Settings(EMAIL_VERIFICATION_MODE="false")
    # Strong key passes
    ok = Settings(DATABASE_URL=pg_url, SECRET_KEY="a" * 48)
    assert ok.SECRET_KEY == "a" * 48


@pytest.mark.asyncio
async def test_reject_user_protects_owner_and_admin_from_senior(bootstrap_test_password, monkeypatch):
    from app.core.bootstrap import ensure_bootstrap_admin

    monkeypatch.setenv("BOOTSTRAP_ADMIN_EMAIL", "owner_reject@example.com")
    config_module.get_settings.cache_clear()
    try:
        owner = await ensure_bootstrap_admin()
    finally:
        config_module.get_settings.cache_clear()
    assert owner is not None

    async with _client() as client:
        owner_login = await client.post(
            "/api/v1/auth/login",
            data={"username": owner.username, "password": bootstrap_test_password},
        )
        owner_h = {"Authorization": f"Bearer {owner_login.json()['access_token']}"}
        senior_resp = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "rejectsenior",
                "email": "rejectsenior@example.com",
                "password": "StrongPass123!",
                "role": "senior",
            },
            headers=owner_h,
        )
        assert senior_resp.status_code == 201
        senior_login = await client.post(
            "/api/v1/auth/login",
            data={"username": "rejectsenior", "password": "StrongPass123!"},
        )
        senior_h = {"Authorization": f"Bearer {senior_login.json()['access_token']}"}

        # Senior cannot reject owner
        r1 = await client.post(f"/api/v1/auth/users/{owner.id}/reject", headers=senior_h)
        assert r1.status_code == 403
        # Owner cannot reject self
        r2 = await client.post(f"/api/v1/auth/users/{owner.id}/reject", headers=owner_h)
        assert r2.status_code == 400


@pytest.mark.asyncio
async def test_update_me_rejects_weak_password():
    async with _client() as client:
        reg = await client.post(
            "/api/v1/auth/register",
            json={"username": "weakme", "email": "weakme@example.com", "password": "StrongPass123!"},
        )
        uid = reg.json()["id"]
        async with engine.begin() as conn:
            await conn.execute(
                text("UPDATE users SET active = true, email_verified = true WHERE id = :uid"),
                {"uid": uid},
            )
        tok = await client.post(
            "/api/v1/auth/login",
            data={"username": "weakme", "password": "StrongPass123!"},
        )
        h = {"Authorization": f"Bearer {tok.json()['access_token']}"}
        r = await client.put("/api/v1/auth/me", json={"password": "password", "current_password": "StrongPass123!"}, headers=h)
        assert r.status_code == 400 and "zayıf" in r.json()["detail"]


# ── Brevo provider & auth config tests ─────────────────────────────────────

def test_mail_active_provider_priority_and_brevo_sender(monkeypatch):
    from app.core.config import Settings

    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(
            BREVO_API_KEY="xkeysib-test",
            BREVO_FROM="CZAL Software <club@example.com>",
            RESEND_API_KEY="re_test",
            RESEND_FROM="CZAL Software <onay@example.com>",
            SMTP_USER="u@example.com",
            SMTP_PASSWORD="pw",
        ),
    )
    assert mailer_mod.active_provider() == "brevo"
    assert mailer_mod.is_configured() is True

    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(
            BREVO_API_KEY="",
            RESEND_API_KEY="re_test",
            RESEND_FROM="CZAL Software <onay@example.com>",
            SMTP_USER="u@example.com",
            SMTP_PASSWORD="pw",
        ),
    )
    assert mailer_mod.active_provider() == "resend"

    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(
            BREVO_API_KEY="",
            RESEND_API_KEY="",
            SMTP_USER="u@example.com",
            SMTP_PASSWORD="pw",
        ),
    )
    assert mailer_mod.active_provider() == "smtp"

    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(
            BREVO_API_KEY="",
            RESEND_API_KEY="",
            SMTP_USER="",
            SMTP_PASSWORD="",
        ),
    )
    assert mailer_mod.active_provider() == "none"

    # Brevo HTTP request contract
    captured = {}

    class _OkResp:
        status_code = 201
        text = '{"messageId":"<1>"}'

    def fake_post(url, headers=None, json=None, timeout=None):
        captured["url"] = url
        captured["headers"] = headers
        captured["json"] = json
        return _OkResp()

    import httpx as httpx_mod

    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(BREVO_API_KEY="xkeysib-123", BREVO_FROM="CZAL Software <club@gmail.com>"),
    )
    monkeypatch.setattr(httpx_mod, "post", fake_post)
    mailer_mod._brevo_gonder("member@example.com", "Konu", "İçerik")
    assert captured["url"] == "https://api.brevo.com/v3/smtp/email"
    assert captured["headers"]["api-key"] == "xkeysib-123"
    assert captured["json"]["sender"] == {"email": "club@gmail.com", "name": "CZAL Software"}
    assert captured["json"]["to"] == [{"email": "member@example.com"}]


def test_apps_script_webhook_priority_ssrf_and_contract(monkeypatch):
    from app.core.config import Settings
    import httpx as httpx_mod

    # URL alone without secret must NOT select apps_script
    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(
            MAIL_WEBHOOK_URL="https://script.google.com/macros/s/demo/exec",
            MAIL_WEBHOOK_SECRET="",
            BREVO_API_KEY="xkeysib-fallback",
            BREVO_FROM="CZAL Software <club@example.com>",
        ),
    )
    assert mailer_mod.active_provider() == "brevo"

    # URL + secret takes highest priority over Brevo, Resend, and SMTP
    monkeypatch.setattr(
        mailer_mod,
        "get_settings",
        lambda: Settings(
            MAIL_WEBHOOK_URL="https://script.google.com/macros/s/demo/exec",
            MAIL_WEBHOOK_SECRET="top-secret-value-1234",
            MAIL_WEBHOOK_FROM_NAME="CZAL Test",
            BREVO_API_KEY="xkeysib-test",
            RESEND_API_KEY="re_test",
            RESEND_FROM="CZAL Software <onay@example.com>",
            SMTP_USER="u@example.com",
            SMTP_PASSWORD="pw",
        ),
    )
    assert mailer_mod.active_provider() == "apps_script"
    assert mailer_mod.is_configured() is True

    # SSRF / non-HTTPS guardrails
    for bad_url in (
        "http://script.google.com/macros/s/demo/exec",
        "https://localhost/hook",
        "https://127.0.0.1/hook",
        "https://169.254.169.254/latest/meta-data/",
        "https://10.0.0.5/hook",
        "https://internal.local/hook",
    ):
        with pytest.raises(mailer_mod.WebhookMailError):
            mailer_mod._validate_webhook_url(bad_url)

    # Successful POST with follow_redirects=True
    captured = {}

    class _Resp:
        def __init__(self, status_code, text, json_data=None, bad_json=False):
            self.status_code = status_code
            self.text = text
            self._json_data = json_data
            self._bad_json = bad_json

        def json(self):
            if self._bad_json:
                raise ValueError("not json")
            return self._json_data

    def fake_ok_post(url, headers=None, json=None, follow_redirects=False, timeout=None):
        captured["url"] = url
        captured["headers"] = headers
        captured["json"] = json
        captured["follow_redirects"] = follow_redirects
        captured["timeout"] = timeout
        return _Resp(200, '{"ok":true}', {"ok": True, "remainingQuota": 99})

    monkeypatch.setattr(httpx_mod, "post", fake_ok_post)
    mailer_mod._webhook_gonder("uye@example.com", "Doğrulama Kodu", "Kod: 123456")
    assert captured["url"] == "https://script.google.com/macros/s/demo/exec"
    assert captured["follow_redirects"] is True
    assert captured["json"] == {
        "secret": "top-secret-value-1234",
        "to": "uye@example.com",
        "subject": "Doğrulama Kodu",
        "text": "Kod: 123456",
        "fromName": "CZAL Test",
    }

    # HTML auth-wall (non-JSON) raises clear WebhookMailError
    monkeypatch.setattr(
        httpx_mod,
        "post",
        lambda *a, **kw: _Resp(200, "<html>Sign in</html>", bad_json=True),
    )
    with pytest.raises(mailer_mod.WebhookMailError, match="JSON"):
        mailer_mod._webhook_gonder("uye@example.com", "Konu", "Gövde")

    # JSON {ok: false} raises WebhookMailError with error detail
    monkeypatch.setattr(
        httpx_mod,
        "post",
        lambda *a, **kw: _Resp(200, '{"ok":false,"error":"Yetkisiz istek."}', {"ok": False, "error": "Yetkisiz istek."}),
    )
    with pytest.raises(mailer_mod.WebhookMailError, match="Yetkisiz istek"):
        mailer_mod._webhook_gonder("uye@example.com", "Konu", "Gövde")


@pytest.mark.asyncio
async def test_auth_config_endpoint_and_email_verification_lifecycle(monkeypatch):
    assert "email_verification_tokens" in CRITICAL_TABLES

    sent_emails: list[dict] = []

    async def fake_send_mail(to, subject, body):
        sent_emails.append({"to": to, "subject": subject, "body": body})
        return True

    monkeypatch.setenv("BREVO_API_KEY", "xkeysib-live-test")
    monkeypatch.setenv("BREVO_FROM", "CZAL Software <club@gmail.com>")
    monkeypatch.setenv("EMAIL_VERIFICATION_MODE", "auto")
    config_module.get_settings.cache_clear()
    monkeypatch.setattr("app.api.v1.auth.send_mail", fake_send_mail)

    try:
        async with _client() as client:
            cfg = await client.get("/api/v1/auth/config")
            assert cfg.status_code == 200
            cfg_body = cfg.json()
            assert cfg_body == {
                "mail_enabled": True,
                "mail_provider": "brevo",
                "email_verification_required": True,
                "bruteforce_protection": True,
            }

            # 1) Register -> email_verified=False, 6-digit email sent, hashed in DB
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "username": "verifyme",
                    "email": "verifyme@example.com",
                    "password": "StrongPass123!",
                },
            )
            assert reg.status_code == 201, reg.text
            assert reg.json()["email_verified"] is False
            assert reg.json()["active"] is False
            user_id = reg.json()["id"]
            assert len(sent_emails) == 1
            assert "CZAL Software" in sent_emails[0]["subject"]
            match = re.search(r"\b(\d{6})\b", sent_emails[0]["body"])
            assert match, sent_emails[0]["body"]
            first_code = match.group(1)

            async with AsyncSessionLocal() as db:
                row = (
                    await db.execute(
                        select(EmailVerificationToken).where(
                            EmailVerificationToken.user_id == user_id
                        )
                    )
                ).scalar_one()
                assert row.code_hash != first_code
                assert len(row.code_hash) == 64

            # 2) Login before verify -> 403 X-Auth-Reason: email_unverified
            pre_login = await client.post(
                "/api/v1/auth/login",
                data={"username": "verifyme", "password": "StrongPass123!"},
            )
            assert pre_login.status_code == 403
            assert pre_login.headers.get("x-auth-reason") == "email_unverified"

            # 3) Resend within 60s cooldown -> generic 200, NO new email sent
            resend_early = await client.post(
                "/api/v1/auth/resend-verification",
                json={"identifier": "verifyme@example.com"},
            )
            assert resend_early.status_code == 200
            assert len(sent_emails) == 1

            # 4) 5 wrong codes -> locks verify scope (429 + Retry-After) & invalidates token
            wrong = "000000" if first_code != "000000" else "999999"
            for i in range(4):
                w = await client.post(
                    "/api/v1/auth/verify-email",
                    json={"identifier": "verifyme@example.com", "code": wrong},
                )
                assert w.status_code == 400, f"attempt {i}: {w.text}"
            w5 = await client.post(
                "/api/v1/auth/verify-email",
                json={"identifier": "verifyme@example.com", "code": wrong},
            )
            assert w5.status_code == 429
            assert int(w5.headers["Retry-After"]) >= 1

            # Reset brute-force lock to test resend after cooldown
            bruteforce_guard.reset()

            # 5) Backdate token created_at by 61s -> resend sends fresh code
            async with AsyncSessionLocal() as db:
                tok = (
                    await db.execute(
                        select(EmailVerificationToken).where(
                            EmailVerificationToken.user_id == user_id
                        )
                    )
                ).scalar_one()
                tok.created_at = datetime.now(timezone.utc) - timedelta(seconds=61)
                await db.commit()

            resend_ok = await client.post(
                "/api/v1/auth/resend-verification",
                json={"identifier": "verifyme@example.com"},
            )
            assert resend_ok.status_code == 200
            assert len(sent_emails) == 2
            match2 = re.search(r"\b(\d{6})\b", sent_emails[1]["body"])
            assert match2
            second_code = match2.group(1)

            # 6) Valid 6-digit code verifies email
            ver = await client.post(
                "/api/v1/auth/verify-email",
                json={"identifier": "verifyme", "code": second_code},
            )
            assert ver.status_code == 200, ver.text
            assert ver.json()["email_verified"] is True
            assert ver.json()["active"] is False

            # Replay rejected
            replay = await client.post(
                "/api/v1/auth/verify-email",
                json={"identifier": "verifyme", "code": second_code},
            )
            assert replay.status_code == 400

            # Still pending approval -> 403 WITHOUT email_unverified header
            pending_login = await client.post(
                "/api/v1/auth/login",
                data={"username": "verifyme", "password": "StrongPass123!"},
            )
            assert pending_login.status_code == 403
            assert pending_login.headers.get("x-auth-reason") != "email_unverified"

            # Approve -> login 200
            async with engine.begin() as conn:
                await conn.execute(
                    text("UPDATE users SET active = true WHERE id = :uid"),
                    {"uid": user_id},
                )
            ok_login = await client.post(
                "/api/v1/auth/login",
                data={"username": "verifyme", "password": "StrongPass123!"},
            )
            assert ok_login.status_code == 200, ok_login.text

            # Verify audit log recorded
            async with AsyncSessionLocal() as db:
                verified_log = (
                    await db.execute(
                        select(AuditLog).where(
                            AuditLog.action == "user.email_verified",
                            AuditLog.user_id == user_id,
                        )
                    )
                ).scalar_one_or_none()
                assert verified_log is not None

            # Verify password reset email uses new branding
            await client.post(
                "/api/v1/auth/password-reset/request",
                json={"identifier": "verifyme@example.com"},
            )
            assert "Ordexa" not in sent_emails[-1]["subject"]
            assert "CZAL Software" in sent_emails[-1]["subject"]
    finally:
        config_module.get_settings.cache_clear()
