from typing import Any

from sentence_transformers import CrossEncoder


class Reranker:
    """
    Reranks retrieved documents using a
    CrossEncoder model.
    """

    def __init__(
        self,
        model_name: str = "cross-encoder/ms-marco-MiniLM-L-6-v2",
    ):
        self.model_name = model_name

        self.model = CrossEncoder(
            model_name
        )

    def rerank(
        self,
        query: str,
        documents: list[str],
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        """
        Rerank documents according to their
        relevance to the query.
        """

        if not query or not query.strip():
            return []

        if not documents:
            return []

        if top_k <= 0:
            raise ValueError(
                "top_k must be greater than zero."
            )

        pairs = [
            [query, document]
            for document in documents
        ]

        scores = self.model.predict(
            pairs
        )

        results = []

        for document, score in zip(
            documents,
            scores,
        ):
            results.append(
                {
                    "document": document,
                    "score": float(score),
                }
            )

        results.sort(
            key=lambda item: item["score"],
            reverse=True,
        )

        return results[:top_k]