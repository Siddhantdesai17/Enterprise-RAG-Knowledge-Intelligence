from typing import Any

import app.vectorstore.chroma
from app.embeddings.service import (
    generate_embedding,
)


class RAGService:
    """
    Basic Retrieval-Augmented Generation
    retrieval service.

    Phase 8 focuses on retrieving relevant
    document chunks from ChromaDB.
    """

    def __init__(
        self,
        vectorstore: app.vectorstore.chroma.ChromaService | None = None,
    ):
        self.vectorstore = (
            vectorstore
            if vectorstore is not None
            else app.vectorstore.chroma.ChromaService()
        )

    def retrieve(
        self,
        query: str,
        top_k: int = 5,
    ) -> dict[str, Any]:
        """
        Retrieve the most relevant document
        chunks for a user query.
        """

        if not query or not query.strip():
            raise ValueError(
                "Query cannot be empty."
            )

        query = query.strip()

        query_embedding = generate_embedding(
            query
        )

        results = self.vectorstore.search(
            query_embedding=query_embedding,
            top_k=top_k,
        )

        return results

    def build_context(
        self,
        results: dict[str, Any],
    ) -> str:
        """
        Convert retrieved chunks into a single
        context string for the LLM.
        """

        documents = results.get(
            "documents",
            [],
        )

        if not documents:
            return ""

        documents = documents[0]

        context_parts = []

        for index, document in enumerate(
            documents,
            start=1,
        ):
            context_parts.append(
                f"[Context {index}]\n"
                f"{document}"
            )

        return "\n\n".join(
            context_parts
        )

    def retrieve_with_context(
        self,
        query: str,
        top_k: int = 5,
    ) -> dict[str, Any]:
        """
        Retrieve relevant chunks and build
        context for downstream generation.
        """

        results = self.retrieve(
            query=query,
            top_k=top_k,
        )

        context = self.build_context(
            results
        )

        return {
            "query": query,
            "context": context,
            "results": results,
        }