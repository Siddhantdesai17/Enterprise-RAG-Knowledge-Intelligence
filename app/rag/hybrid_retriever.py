
from typing import Any


class HybridRetriever:

    def __init__(
        self,
        vector_retriever,
        bm25_service,
    ):
        self.vector_retriever = vector_retriever
        self.bm25_service = bm25_service
        self.rrf_k = 60

    def retrieve(
        self,
        query: str,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:

        if not query or not query.strip():
            return []

        if top_k <= 0:
            return []

        # 1. Vector retrieval
        vector_results = self.vector_retriever.retrieve(
            query=query,
            top_k=top_k,
        )

        # 2. BM25 keyword retrieval
        keyword_results = self.bm25_service.search(
            query=query,
            top_k=top_k,
        )

        # 3. Merge using Reciprocal Rank Fusion
        merged = {}

        # Process vector results
        for rank, result in enumerate(
            vector_results,
            start=1,
        ):

            key = self._create_key(result)

            if key is None:
                continue

            distance = result.get("distance")

            vector_score = (
                1.0 / (1.0 + float(distance))
                if distance is not None
                else 0.0
            )

            if key not in merged:
                merged[key] = {
                    "document": result.get(
                        "document",
                        result.get("text", ""),
                    ),
                    "text": result.get(
                        "text",
                        result.get("document", ""),
                    ),
                    "chunk_id": result.get("chunk_id"),
                    "metadata": result.get("metadata") or {},
                    "vector_score": 0.0,
                    "keyword_score": 0.0,
                    "vector_rank": None,
                    "keyword_rank": None,
                    "rrf_score": 0.0,
                }

            item = merged[key]

            item["vector_score"] = vector_score
            item["vector_rank"] = rank

            item["rrf_score"] += (
                1.0 / (self.rrf_k + rank)
            )

        # Process BM25 results
        for rank, result in enumerate(
            keyword_results,
            start=1,
        ):

            key = self._create_key(result)

            if key is None:
                continue

            if key not in merged:
                merged[key] = {
                    "document": result.get(
                        "document",
                        result.get("text", ""),
                    ),
                    "text": result.get(
                        "text",
                        result.get("document", ""),
                    ),
                    "chunk_id": result.get("chunk_id"),
                    "metadata": result.get("metadata") or {},
                    "vector_score": 0.0,
                    "keyword_score": 0.0,
                    "vector_rank": None,
                    "keyword_rank": None,
                    "rrf_score": 0.0,
                }

            item = merged[key]

            item["keyword_score"] = float(
                result.get("score", 0.0)
            )

            item["keyword_rank"] = rank

            item["rrf_score"] += (
                1.0 / (self.rrf_k + rank)
            )

        # 4. Sort by combined RRF score
        final_results = sorted(
            merged.values(),
            key=lambda item: item["rrf_score"],
            reverse=True,
        )

        return final_results[:top_k]

    @staticmethod
    def _create_key(
        result: dict[str, Any],
    ) -> str | None:

        chunk_id = result.get("chunk_id")

        if chunk_id:
            return f"chunk:{chunk_id}"

        document = (
            result.get("document")
            or result.get("text")
            or ""
        )

        normalized = document.strip()

        if normalized:
            return f"text:{normalized}"

        return None
