from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient


def auth_headers(token: str | None) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"} if token else {}


def login(client: TestClient, username: str, *, staff: bool = False) -> str:
    path = "/admin/auth/login" if staff else "/auth/login"
    response = client.post(
        path, json={"username": username, "password": "DemoOnly123!"}
    )
    assert response.status_code == 200, f"{login.__name__} {username}: {response.text}"
    body: dict[str, Any] = response.json()
    assert body["token_type"] == "bearer"
    return str(body["access_token"])
