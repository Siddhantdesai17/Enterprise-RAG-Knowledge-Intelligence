
import pytest

from app.auth.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


def test_password_hashing():
    password = "TestPass@123"

    hashed = hash_password(password)

    assert hashed != password
    assert verify_password(password, hashed)


def test_invalid_password():
    hashed = hash_password("TestPass@123")

    assert not verify_password("WrongPass@123", hashed)


def test_access_token_creation():
    user_id = 101

    token, expires_in = create_access_token(user_id)

    payload = decode_access_token(token)

    assert payload["sub"] == str(user_id)
    assert expires_in > 0


def test_invalid_token():
    with pytest.raises(Exception):  # noqa: B017
        decode_access_token("invalid.token.value")


def test_token_contains_expiration():
    token, _ = create_access_token(101)

    payload = decode_access_token(token)

    assert "exp" in payload
    assert "iat" in payload
