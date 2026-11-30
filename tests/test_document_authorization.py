
from types import SimpleNamespace

from app.auth.access import (
    can_access_document,
    is_admin,
)


def make_user(
    email="user1@test.com",
    role="employee",
    department="IT",
):
    return SimpleNamespace(
        id=1,
        email=email,
        role=role,
        department=department,
    )


def make_document(
    uploaded_by="user1@test.com",
    department="IT",
    access_level="employee",
):
    return SimpleNamespace(
        uploaded_by=uploaded_by,
        department=department,
        access_level=access_level,
    )


def test_document_owner_can_access_private_document():
    user = make_user()
    document = make_document(access_level="admin")

    assert can_access_document(document, user)


def test_same_department_can_access_employee_document():
    user = make_user(
        email="user2@test.com",
        department="IT",
    )

    document = make_document(
        uploaded_by="user1@test.com",
        access_level="employee",
    )

    assert can_access_document(document, user)


def test_other_department_cannot_access_employee_document():
    user = make_user(
        email="user3@test.com",
        department="HR",
    )

    document = make_document(
        uploaded_by="user1@test.com",
        access_level="employee",
    )

    assert not can_access_document(document, user)


def test_public_document_is_accessible():
    user = make_user(
        email="user3@test.com",
        department="HR",
    )

    document = make_document(
        uploaded_by="user1@test.com",
        access_level="public",
    )

    assert can_access_document(document, user)


def test_admin_can_access_any_document():
    admin = make_user(
        email="admin@test.com",
        role="admin",
        department="HR",
    )

    document = make_document(
        uploaded_by="user1@test.com",
        department="IT",
        access_level="admin",
    )

    assert is_admin(admin)
    assert can_access_document(document, admin)


def test_employee_cannot_access_private_document_of_another_user():
    user = make_user(
        email="user2@test.com",
        department="IT",
    )

    document = make_document(
        uploaded_by="user1@test.com",
        access_level="admin",
    )

    assert not can_access_document(document, user)


def test_employee_without_department_cannot_access_employee_document():
    user = make_user(
        email="user2@test.com",
        department=None,
    )

    document = make_document(
        uploaded_by="user1@test.com",
        department="IT",
        access_level="employee",
    )

    assert not can_access_document(document, user)
