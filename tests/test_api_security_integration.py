
from app.main import app

API_PREFIX = "/api/v1"

def get_chat_endpoint(suffix, method="post"):
    paths = app.openapi().get("paths", {})

    matches = [
        path
        for path, methods in paths.items()
        if path.endswith(suffix) and method in methods
    ]

    assert len(matches) == 1, (
        f"Expected one {method.upper()} endpoint ending "
        f"in {suffix}, found: {matches}"
    )

    return matches[0]


def register_and_login(client):
    email = "integration.employee@example.com"
    password = "IntegrationPass@123"

    register_response = client.post(
        f"{API_PREFIX}/auth/register",
        json={
            "email": email,
            "full_name": "Integration Employee",
            "password": password,
            "department": "Finance",
        },
    )

    assert register_response.status_code == 201

    login_response = client.post(
        f"{API_PREFIX}/auth/login",
        json={
            "email": email,
            "password": password,
        },
    )

    assert login_response.status_code == 200

    token = login_response.json()["access_token"]

    return {
        "Authorization": f"Bearer {token}"
    }


def test_documents_list_requires_authentication(test_client):
    response = test_client.get(
        f"{API_PREFIX}/documents"
    )

    assert response.status_code == 401


def test_document_details_require_authentication(test_client):
    response = test_client.get(
        f"{API_PREFIX}/documents/UNKNOWN-DOCUMENT"
    )

    assert response.status_code == 401


def test_document_processing_requires_authentication(test_client):
    response = test_client.post(
        f"{API_PREFIX}/documents/UNKNOWN-DOCUMENT/process"
    )

    assert response.status_code == 401


def test_document_upload_requires_authentication(test_client):
    response = test_client.post(
        f"{API_PREFIX}/documents/upload",
        files={
            "file": (
                "security-test.pdf",
                b"%PDF-1.4\nTest PDF content",
                "application/pdf",
            )
        },
    )

    assert response.status_code == 401


def test_chat_query_requires_authentication(test_client):
    endpoint = get_chat_endpoint("/query")

    response = test_client.post(
        endpoint,
        json={
            "question": "Explain the company leave policy."
        },
    )

    assert response.status_code == 401


def test_chat_stream_requires_authentication(test_client):
    endpoint = get_chat_endpoint("/stream")

    response = test_client.post(
        endpoint,
        json={
            "question": "Explain the company leave policy."
        },
    )

    assert response.status_code == 401


def test_profile_requires_authentication(test_client):
    response = test_client.get(
        f"{API_PREFIX}/auth/me"
    )

    assert response.status_code == 401


def test_authenticated_user_can_access_profile(test_client):
    headers = register_and_login(test_client)

    response = test_client.get(
        f"{API_PREFIX}/auth/me",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["email"] == "integration.employee@example.com"


def test_conversation_list_requires_authentication(test_client):
    paths = app.openapi().get("paths", {})

    candidates = [
        path
        for path, methods in paths.items()
        if "conversation" in path.lower()
        and "get" in methods
        and "{" not in path
    ]

    assert candidates, "No conversation-list GET endpoint found in OpenAPI."

    response = test_client.get(
        candidates[0]
    )

    assert response.status_code == 401
