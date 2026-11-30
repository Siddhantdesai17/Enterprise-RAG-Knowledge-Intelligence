from dataclasses import dataclass


@dataclass
class TextChunk:
    """
    Represents a single chunk of document text.
    """

    chunk_index: int
    content: str
    character_count: int


def chunk_text(
    text: str,
    chunk_size: int = 1000,
    chunk_overlap: int = 200,
) -> list[TextChunk]:
    """
    Split text into overlapping chunks.

    Args:
        text: Cleaned document text.
        chunk_size: Maximum number of characters per chunk.
        chunk_overlap: Number of characters shared between chunks.

    Returns:
        List of TextChunk objects.
    """

    if not text:
        return []

    if chunk_size <= 0:
        raise ValueError(
            "chunk_size must be greater than 0."
        )

    if chunk_overlap < 0:
        raise ValueError(
            "chunk_overlap cannot be negative."
        )

    if chunk_overlap >= chunk_size:
        raise ValueError(
            "chunk_overlap must be smaller than chunk_size."
        )

    chunks = []

    start = 0
    chunk_index = 0

    text_length = len(text)

    while start < text_length:

        end = min(
            start + chunk_size,
            text_length,
        )

        chunk = text[start:end].strip()

        if chunk:
            chunks.append(
                TextChunk(
                    chunk_index=chunk_index,
                    content=chunk,
                    character_count=len(chunk),
                )
            )

            chunk_index += 1

        if end >= text_length:
            break

        start = end - chunk_overlap

    return chunks