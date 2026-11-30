from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.core.config import settings


async def validate_document(file: UploadFile) -> bytes:
    """
    Validate uploaded document.

    Checks:
    - filename
    - extension
    - file size
    """

    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="Filename is required.",
        )

    extension = Path(file.filename).suffix.lower().lstrip(".")

    if extension not in settings.allowed_file_extensions:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Unsupported file type: .{extension}. "
                f"Allowed types: "
                f"{', '.join(settings.allowed_file_extensions)}"
            ),
        )

    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty.",
        )

    if len(content) > settings.max_file_size_bytes:
        raise HTTPException(
            status_code=413,
            detail=(
                f"File exceeds maximum allowed size "
                f"of {settings.MAX_FILE_SIZE_MB} MB."
            ),
        )

    return content