
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
)
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.auth.access import get_accessible_document, is_admin
from app.auth.dependencies import get_current_user
from app.database.connection import get_db
from app.database.models import Document, DocumentChunk, User
from app.ingestion.processing_service import process_document
from app.ingestion.schemas import DocumentListResponse, DocumentResponse
from app.ingestion.service import upload_document

router = APIRouter(prefix="/documents", tags=["Documents"])


def apply_document_access_filter(query, user):
    """
    Apply document-level authorization before search,
    counting, and pagination.
    """
    if is_admin(user):
        return query

    email = (user.email or "").strip().lower()
    department = (user.department or "").strip().lower()

    access_conditions = [
        func.lower(func.trim(Document.access_level)) == "public",
    ]

    if email:
        access_conditions.append(
            func.lower(func.trim(Document.uploaded_by)) == email
        )

    if department:
        access_conditions.append(
            (
                func.lower(func.trim(Document.access_level)) == "employee"
            )
            & (
                func.lower(func.trim(Document.department)) == department
            )
        )

    return query.filter(or_(*access_conditions))


@router.get("", response_model=DocumentListResponse)
def list_documents(
    q: str | None = Query(default=None, max_length=255),
    status: str | None = Query(default=None, max_length=50),
    department: str | None = Query(default=None, max_length=100),
    file_type: str | None = Query(default=None, max_length=30),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    query = apply_document_access_filter(
        db.query(Document),
        user,
    )

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Document.filename.ilike(pattern),
                Document.document_id.ilike(pattern),
            )
        )

    if status and status.strip():
        query = query.filter(
            func.lower(Document.status) == status.strip().lower()
        )

    # Department filtering is available only to administrators.
    if is_admin(user) and department and department.strip():
        query = query.filter(
            func.lower(func.trim(Document.department))
            == department.strip().lower()
        )

    if file_type and file_type.strip():
        query = query.filter(
            func.lower(Document.file_type)
            == file_type.strip().lstrip(".").lower()
        )

    total = query.count()

    documents = (
        query.order_by(Document.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    document_ids = [item.document_id for item in documents]
    counts = {}

    if document_ids:
        rows = (
            db.query(
                DocumentChunk.document_id,
                func.count(DocumentChunk.id),
            )
            .filter(DocumentChunk.document_id.in_(document_ids))
            .group_by(DocumentChunk.document_id)
            .all()
        )

        counts = {
            document_id: count
            for document_id, count in rows
        }

    items = []

    for document in documents:
        response = DocumentResponse.model_validate(document)

        items.append(
            response.model_copy(
                update={
                    "chunks_count": counts.get(
                        document.document_id,
                        0,
                    )
                }
            )
        )

    return DocumentListResponse(
        items=items,
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get("/{document_id}", response_model=DocumentResponse)
def get_document_details(
    document_id: str,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    document = get_accessible_document(
        db,
        document_id,
        user,
    )

    chunks_count = (
        db.query(func.count(DocumentChunk.id))
        .filter(DocumentChunk.document_id == document_id)
        .scalar()
        or 0
    )

    response = DocumentResponse.model_validate(document)

    return response.model_copy(
        update={"chunks_count": chunks_count}
    )


@router.post("/upload", response_model=DocumentResponse)
async def upload_document_endpoint(
    file: UploadFile = File(...),  # noqa: B008
    department: str | None = Form(None),
    access_level: str = Form("employee"),
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    if is_admin(user):
        effective_department = (
            department.strip()
            if department and department.strip()
            else user.department
        )

        effective_access_level = access_level.strip().lower()

        if effective_access_level not in {
            "admin",
            "employee",
            "public",
        }:
            raise HTTPException(
                status_code=422,
                detail="Invalid access level.",
            )
    else:
        # Employees cannot choose another department,
        # publish documents, or assign admin access.
        effective_department = user.department
        effective_access_level = "employee"

    try:
        document = await upload_document(
            file=file,
            db=db,
            department=effective_department,
            access_level=effective_access_level,
            uploaded_by=user.email,
        )

        return document

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc


@router.post(
    "/{document_id}/process",
    response_model=DocumentResponse,
)
async def process_document_endpoint(
    document_id: str,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    document = get_accessible_document(
        db,
        document_id,
        user,
    )

    # Only the uploader or an administrator can process it.
    uploaded_by = (document.uploaded_by or "").strip().lower()
    user_email = (user.email or "").strip().lower()

    if not is_admin(user) and (
        not uploaded_by or uploaded_by != user_email
    ):
        raise HTTPException(
            status_code=403,
            detail="Only the uploader or an admin can process this document.",
        )

    return process_document(
        document=document,
        db=db,
    )
