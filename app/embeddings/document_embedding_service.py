from sqlalchemy.orm import Session

from app.database.models import DocumentChunk
from app.embeddings.service import (
    generate_embeddings,
)


def generate_chunk_embeddings(
    chunks: list[DocumentChunk],
    db: Session,
) -> list[list[float]]:
    """
    Generate embeddings for document chunks.

    Args:
        chunks: DocumentChunk objects.
        db: SQLAlchemy database session.

    Returns:
        List of embedding vectors.
    """

    if not chunks:
        return []

    texts = [
        chunk.content
        for chunk in chunks
    ]

    embeddings = generate_embeddings(
        texts
    )

    return embeddings