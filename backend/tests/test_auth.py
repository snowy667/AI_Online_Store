from __future__ import annotations

from datetime import datetime, timedelta, timezone

import jwt

from app.auth.security import JWT_ISSUER
from app.config import get_settings
from tests.helpers import auth_headers, login


def test_customer_and_staff_login_are_role_separated(client):
    customer = client.post(
        "/auth/login", json={"username": "demo01", "password": "DemoOnly123!"}
    )
    assert customer.status_code == 200
    body = customer.json()
    assert body["token_type"] == "bearer"
    assert body["user"] == {
        "id": "U001",
        "username": "demo01",
        "display_name": "顾客01",
        "role": "CUSTOMER",
    }
    assert body["access_token"]
    assert "password" not in str(body).lower()

    admin = client.post(
        "/admin/auth/login", json={"username": "admin", "password": "DemoOnly123!"}
    )
    assert admin.status_code == 200
    assert admin.json()["user"]["role"] == "ADMIN"

    support = client.post(
        "/admin/auth/login", json={"username": "support", "password": "DemoOnly123!"}
    )
    assert support.status_code == 200
    assert support.json()["user"]["role"] == "SUPPORT"

    # Valid credentials at the wrong portal are explicitly forbidden.
    assert client.post(
        "/auth/login", json={"username": "admin", "password": "DemoOnly123!"}
    ).status_code == 403
    assert client.post(
        "/admin/auth/login", json={"username": "demo01", "password": "DemoOnly123!"}
    ).status_code == 403


def test_login_failures_have_uniform_401_envelope(client):
    wrong_password = client.post(
        "/auth/login", json={"username": "demo01", "password": "wrong-password"}
    )
    unknown_user = client.post(
        "/auth/login", json={"username": "no-such-user", "password": "wrong-password"}
    )
    assert wrong_password.status_code == unknown_user.status_code == 401
    assert wrong_password.json() == unknown_user.json() == {
        "code": "UNAUTHORIZED",
        "message": "用户名或密码错误",
    }


def test_me_and_invalid_tokens(client):
    token = login(client, "demo02")
    me = client.get("/auth/me", headers=auth_headers(token))
    assert me.status_code == 200
    assert me.json()["username"] == "demo02"
    assert "password_hash" not in me.text

    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers=auth_headers(token + "tampered")).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Basic abc"}).status_code == 401

    settings = get_settings()
    now = datetime.now(timezone.utc)
    expired = jwt.encode(
        {
            "sub": "U001",
            "role": "CUSTOMER",
            "iss": JWT_ISSUER,
            "iat": now - timedelta(hours=2),
            "exp": now - timedelta(hours=1),
        },
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    expired_response = client.get("/auth/me", headers=auth_headers(expired))
    assert expired_response.status_code == 401
    assert expired_response.json()["code"] == "UNAUTHORIZED"


def test_validation_errors_use_unified_envelope(client):
    missing = client.post("/auth/login", json={"username": "demo01"})
    assert missing.status_code == 422
    assert missing.json()["code"] == "VALIDATION_ERROR"
    assert set(missing.json()) == {"code", "message"}

    empty = client.post("/auth/login", json={"username": "  ", "password": "x"})
    assert empty.status_code == 422
    assert empty.json()["code"] == "VALIDATION_ERROR"

    malformed = client.post(
        "/auth/login",
        content=b"{not-json",
        headers={"Content-Type": "application/json"},
    )
    assert malformed.status_code == 422
    assert malformed.json()["code"] == "VALIDATION_ERROR"
