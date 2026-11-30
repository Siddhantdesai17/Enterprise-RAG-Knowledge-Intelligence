import uuid

from sqlalchemy.orm import Session

from app.database.models import Document, DocumentChunk
from app.ingestion.chunker import chunk_text


def create_document_chunks(
    document: Document,
    cleaned_text: str,
    db: Session,
) -> list[DocumentChunk]:
    """
    Create and persist chunks for a processed document.
    """

    chunks = chunk_text(
        cleaned_text,
        chunk_size=1000,
        chunk_overlap=200,
    )

    if not chunks:
        raise ValueError(
            "No chunks were generated from the document."
        )

    document_chunks = []

    for chunk in chunks:

        chunk_id = (
            f"CHUNK-{uuid.uuid4().hex[:12].upper()}"
        )

        document_chunk = DocumentChunk(
            chunk_id=chunk_id,
            document_id=document.document_id,
            chunk_index=chunk.chunk_index,
            content=chunk.content,
            character_count=chunk.character_count,
            department=document.department,
            access_level=document.access_level,
            source_filename=document.filename,
        )

        db.add(document_chunk)

        document_chunks.append(
            document_chunk
        )

    db.commit()

    for document_chunk in document_chunks:
        db.refresh(document_chunk)

    return document_chunks