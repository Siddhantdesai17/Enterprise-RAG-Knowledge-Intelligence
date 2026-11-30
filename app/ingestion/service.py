import uuid
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.database.models import Document
from app.ingestion.validators import validate_document

BASE_UPLOAD_DIR = Path("data/raw")


async def upload_document(
    file: UploadFile,
    db: Session,
    department: str | None = None,
    access_level: str = "employee",
    uploaded_by: str | None = None,
) -> Document:

    content = await validate_document(file)

    document_id = (
        f"DOC-{uuid.uuid4().hex[:12].upper()}"
    )

    extension = (
        Path(file.filename)
        .suffix
        .lower()
        .lstrip(".")
    )

    document_directory = (
        BASE_UPLOAD_DIR / document_id
    )

    document_directory.mkdir(
        parents=True,
        exist_ok=True,
    )

    safe_filename = Path(file.filename).name

    file_path = (
        document_directory / safe_filename
    )

    file_path.write_bytes(content)

    document = Document(
        document_id=document_id,
        filename=safe_filename,
        file_type=extension,
        file_path=str(file_path),
        file_size=len(content),
        status="uploaded",
        department=department,
        access_level=access_level,
        uploaded_by=uploaded_by,
    )

    try:

        db.add(document)
        db.commit()
        db.refresh(document)

    except Exception:

        db.rollback()

        if file_path.exists():
            file_path.unlink()

        raise

    return document