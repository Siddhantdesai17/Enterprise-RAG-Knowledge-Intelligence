from functools import lru_cache

from sentence_transformers import SentenceTransformer

MODEL_NAME = "all-MiniLM-L6-v2"


@lru_cache(maxsize=1)
def get_embedding_model() -> SentenceTransformer:
    """
    Load and cache the embedding model.

    The model is loaded only once and reused
    for subsequent embedding requests.
    """

    return SentenceTransformer(
        MODEL_NAME
    )


def generate_embedding(
    text: str,
) -> list[float]:
    """
    Generate an embedding for a single text.

    Args:
        text: Text to embed.

    Returns:
        Embedding vector as a list of floats.
    """

    if not text or not text.strip():
        raise ValueError(
            "Cannot generate embedding for empty text."
        )

    model = get_embedding_model()

    embedding = model.encode(
        text,
        normalize_embeddings=True,
    )

    return embedding.tolist()


def generate_embeddings(
    texts: list[str],
) -> list[list[float]]:
    """
    Generate embeddings for multiple texts.

    Args:
        texts: List of text strings.

    Returns:
        List of embedding vectors.
    """

    if not texts:
        return []

    if any(
        not text or not text.strip()
        for text in texts
    ):
        raise ValueError(
            "Cannot generate embeddings "
            "for empty text."
        )

    model = get_embedding_model()

    embeddings = model.encode(
        texts,
        normalize_embeddings=True,
        show_progress_bar=False,
    )

    return embeddings.tolist()