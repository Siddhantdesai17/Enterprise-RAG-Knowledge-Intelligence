def get_route_path(app, suffix):
    paths = app.openapi().get("paths", {})

    for path in paths:
        if path.endswith(suffix):
            return path

    raise AssertionError(f"Route not found: {suffix}")


def test_register_user(test_client):
    from app.main import app

    register_url = get_route_path(app, "/auth/register")

    response = test_client.post(
        register_url,
        json={
            "email": "employee@example.com",
            "full_name": "Test Employee",
            "password": "TestPass@123",
            "department": "IT",
        },
    )

    assert response.status_code in (200, 201)

    data = response.json()
    assert data["email"] == "employee@example.com"
    assert data["role"] == "employee"
    assert "hashed_password" not in data


def test_login_and_access_profile(test_client):
    from app.main import app

    register_url = get_route_path(app, "/auth/register")
    login_url = get_route_path(app, "/auth/login")
    profile_url = get_route_path(app, "/auth/me")

    test_client.post(
        register_url,
        json={
            "email": "login@example.com",
            "full_name": "Login Employee",
            "password": "TestPass@123",
            "department": "IT",
        },
    )

    login_response = test_client.post(
        login_url,
        json={
            "email": "login@example.com",
            "password": "TestPass@123",
        },
    )

    assert login_response.status_code == 200

    token_data = login_response.json()
    assert token_data["access_token"]
    assert token_data["token_type"] == "bearer"

    profile_response = test_client.get(
        profile_url,
        headers={
            "Authorization": f"Bearer {token_data['access_token']}"
        },
    )

    assert profile_response.status_code == 200
    assert profile_response.json()["email"] == "login@example.com"


def test_profile_rejects_missing_token(test_client):
    from app.main import app

    profile_url = get_route_path(app, "/auth/me")

    response = test_client.get(profile_url)

    assert response.status_code == 401


def test_login_rejects_wrong_password(test_client):
    from app.main import app

    register_url = get_route_path(app, "/auth/register")
    login_url = get_route_path(app, "/auth/login")

    test_client.post(
        register_url,
        json={
            "email": "wrongpass@example.com",
            "full_name": "Test Employee",
            "password": "TestPass@123",
            "department": "IT",
        },
    )

    response = test_client.post(
        login_url,
        json={
            "email": "wrongpass@example.com",
            "password": "WrongPass@123",
        },
    )

    assert response.status_code == 401