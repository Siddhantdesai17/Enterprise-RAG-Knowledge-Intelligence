
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.database.models import ChatConversation, Document


def user_value(user, field: str):
    if isinstance(user, dict):
        return user.get(field)
    return getattr(user, field, None)


def is_admin(user) -> bool:
    role = user_value(user, "role") or ""
    return role.lower() == "admin"


def can_access_document(document: Document, user) -> bool:
    if is_admin(user):
        return True

    email = (user_value(user, "email") or "").strip().lower()
    department = (user_value(user, "department") or "").strip().lower()

    uploaded_by = (document.uploaded_by or "").strip().lower()
    document_department = (document.department or "").strip().lower()
    access_level = (document.access_level or "").strip().lower()

    # Document uploader can access their own document.
    if email and uploaded_by == email:
        return True

    # Public documents are accessible to authenticated users.
    if access_level == "public":
        return True

    # Employee-level documents are restricted to the same department.
    return bool(access_level == "employee" and department and document_department == department)


def get_accessible_document(
    db: Session,
    document_id: str,
    user,
) -> Document:
    document = (
        db.query(Document)
        .filter(Document.document_id == document_id)
        .first()
    )

    if document is None or not can_access_document(document, user):
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    return document


def conversation_scope(query, user):
    if is_admin(user):
        return query

    user_id = user_value(user, "id")

    return query.filter(ChatConversation.user_id == user_id)
