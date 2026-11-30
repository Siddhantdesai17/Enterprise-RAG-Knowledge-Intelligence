from sqlalchemy.orm import Session

from app.database.models import DocumentChunk
from app.embeddings.service import (
    generate_embeddings,
)


def generate_chunk_embeddings(
    chunks: list[DocumentChunk],
) -> list[list[float]]:
    """
    Generate embeddings for document chunks.
    """

    if not chunks:
        return []

    texts = [
        chunk.content
        for chunk in chunks
    ]

    return generate_embeddings(
        texts
    )


def generate_embeddings_for_document(
    document_id: str,
    db: Session,
) -> list[list[float]]:
    """
    Generate embeddings for all chunks
    belonging to a document.
    """

    chunks = (
        db.query(DocumentChunk)
        .filter(
            DocumentChunk.document_id
            == document_id
        )
        .order_by(
            DocumentChunk.chunk_index
        )
        .all()
    )

    if not chunks:
        raise ValueError(
            "No chunks found for document."
        )

    return generate_chunk_embeddings(
        chunks
    )