from typing import Any

from app.embeddings.service import generate_embedding
from app.vectorstore.chroma import ChromaService


class VectorRetriever:
    """
    Retrieves relevant document chunks
    using vector similarity search.
    """

    def __init__(
        self,
        vectorstore: ChromaService | None = None,
    ):
        self.vectorstore = (
            vectorstore
            if vectorstore is not None
            else ChromaService()
        )

    def retrieve(
        self,
        query: str,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        """
        Retrieve relevant chunks from ChromaDB.
        """

        if not query or not query.strip():
            return []

        if top_k <= 0:
            raise ValueError(
                "top_k must be greater than zero."
            )

        # Generate embedding for user query
        query_embedding = generate_embedding(
            query
        )

        # Search ChromaDB
        results = self.vectorstore.search(
            query_embedding=query_embedding,
            top_k=top_k,
        )

        return self._format_results(results)

    @staticmethod
    def _format_results(
        results: dict[str, Any],
    ) -> list[dict[str, Any]]:
        """
        Convert ChromaDB response into a
        consistent result format.
        """

        documents = (
            results.get("documents") or [[]]
        )[0]

        distances = (
            results.get("distances") or [[]]
        )[0]

        metadatas = (
            results.get("metadatas") or [[]]
        )[0]

        ids = (
            results.get("ids") or [[]]
        )[0]

        formatted_results = []

        for index, document in enumerate(
            documents
        ):
            formatted_results.append(
                {
                    "document": document,
                    "text": document,
                    "distance": (
                        float(distances[index])
                        if index < len(distances)
                        else None
                    ),
                    "metadata": (
                        metadatas[index]
                        if index < len(metadatas)
                        else {}
                    ),
                    "chunk_id": (
                        ids[index]
                        if index < len(ids)
                        else None
                    ),
                }
            )

        return formatted_results