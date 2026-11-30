
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DocumentResponse(BaseModel):
    """
    Response returned for document upload,
    processing, listing, and detail operations.
    """

    model_config = ConfigDict(from_attributes=True)

    document_id: str
    filename: str
    file_type: str
    file_size: int
    status: str
    department: str | None = None
    access_level: str
    uploaded_by: str | None = None
    created_at: datetime
    updated_at: datetime | None = None
    text_length: int = 0
    processing_error: str | None = None
    chunks_count: int = 0


class DocumentListResponse(BaseModel):
    """
    Paginated document inventory response.
    """

    items: list[DocumentResponse]
    total: int
    skip: int
    limit: int
