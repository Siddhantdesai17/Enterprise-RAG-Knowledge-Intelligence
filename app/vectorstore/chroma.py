from pathlib import Path
from typing import Any

import chromadb

from app.core.config import settings

CHROMA_DB_DIR = Path(settings.CHROMA_DB_DIR)

COLLECTION_NAME = "enterprise_documents"


class ChromaService:
    """
    Service responsible for interacting with ChromaDB.
    """

    def __init__(
        self,
        persist_directory: str | Path = CHROMA_DB_DIR,
        collection_name: str = COLLECTION_NAME,
    ):
        self.persist_directory = Path(
            persist_directory
        )

        self.persist_directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        self.client = chromadb.PersistentClient(
            path=str(self.persist_directory)
        )

        self.collection = (
            self.client.get_or_create_collection(
                name=collection_name,
                metadata={
                    "description": (
                        "Enterprise RAG "
                        "document embeddings"
                    )
                },
            )
        )

    def add_document_chunks(
        self,
        chunk_ids: list[str],
        chunks: list[str],
        embeddings: list[list[float]],
        metadatas: list[dict[str, Any]],
    ) -> None:
        """
        Store document chunks, embeddings,
        and metadata in ChromaDB.
        """

        if not chunk_ids:
            raise ValueError(
                "chunk_ids cannot be empty."
            )

        if not chunks:
            raise ValueError(
                "chunks cannot be empty."
            )

        if not embeddings:
            raise ValueError(
                "embeddings cannot be empty."
            )

        if not metadatas:
            raise ValueError(
                "metadatas cannot be empty."
            )

        if not (
            len(chunk_ids)
            == len(chunks)
            == len(embeddings)
            == len(metadatas)
        ):
            raise ValueError(
                "chunk_ids, chunks, embeddings "
                "and metadatas must have the "
                "same length."
            )

        self.collection.add(
            ids=chunk_ids,
            documents=chunks,
            embeddings=embeddings,
            metadatas=metadatas,
        )

    def search(
        self,
        query_embedding: list[float],
        top_k: int = 5,
    ) -> dict[str, Any]:
        """
        Perform vector similarity search.
        """

        if not query_embedding:
            raise ValueError(
                "query_embedding cannot be empty."
            )

        if top_k <= 0:
            raise ValueError(
                "top_k must be greater than zero."
            )

        results = self.collection.query(
            query_embeddings=[query_embedding],
            n_results=top_k,
        )

        return results

    def delete_document(
        self,
        document_id: str,
    ) -> None:
        """
        Delete all chunks belonging to
        a document.
        """

        self.collection.delete(
            where={
                "document_id": document_id
            }
        )

    def count(self) -> int:
        """
        Return number of stored chunks.
        """

        return self.collection.count()