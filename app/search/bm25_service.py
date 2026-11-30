
import logging
import re
from threading import RLock
from typing import Any

from rank_bm25 import BM25Okapi
from sqlalchemy.orm import Session

from app.database.models import Document, DocumentChunk

logger = logging.getLogger(__name__)


class BM25Service:

    def __init__(self):
        self.documents: list[str] = []
        self.tokenized_documents: list[list[str]] = []
        self.document_records: list[dict[str, Any]] = []
        self.bm25 = None
        self._lock = RLock()

    def build_index(
        self,
        chunks: list[DocumentChunk],
    ) -> int:
        """
        Build an in-memory BM25 index from MySQL chunks.
        """

        records = []

        for chunk in chunks:

            if not chunk.content or not chunk.content.strip():
                continue

            records.append({
                "document": chunk.content,
                "chunk_id": chunk.chunk_id,
                "metadata": {
                    "document_id": chunk.document_id,
                    "chunk_index": chunk.chunk_index,
                    "department": chunk.department,
                    "access_level": chunk.access_level,
                    "source_filename": chunk.source_filename,
                    "source_type": "document",
                },
            })

        documents = [
            record["document"]
            for record in records
        ]

        tokenized_documents = [
            self._tokenize(document)
            for document in documents
        ]

        with self._lock:

            self.documents = documents
            self.document_records = records
            self.tokenized_documents = tokenized_documents

            if tokenized_documents:
                self.bm25 = BM25Okapi(tokenized_documents)
            else:
                self.bm25 = None

        logger.info(
            "BM25 index built successfully. Total chunks: %s",
            len(records),
        )

        return len(records)

    def search(
        self,
        query: str,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        """
        Retrieve keyword-matched chunks using BM25.
        """

        if not query or not query.strip():
            return []

        if top_k <= 0:
            return []

        tokenized_query = self._tokenize(query)

        if not tokenized_query:
            return []

        with self._lock:

            if self.bm25 is None:
                return []

            scores = self.bm25.get_scores(tokenized_query)

            ranked_indices = sorted(
                range(len(scores)),
                key=lambda index: scores[index],
                reverse=True,
            )[:top_k]

            results = []

            for index in ranked_indices:

                record = self.document_records[index]

                results.append({
                    "document": record["document"],
                    "text": record["document"],
                    "chunk_id": record["chunk_id"],
                    "metadata": record["metadata"],
                    "score": float(scores[index]),
                    "index": index,
                })

            return results

    def count(self) -> int:

        with self._lock:
            return len(self.document_records)

    @staticmethod
    def _tokenize(text: str) -> list[str]:

        return re.findall(
            r"\b[\w'-]+\b",
            text.lower(),
        )


# Shared BM25 instance used throughout the application.
bm25_service = BM25Service()


def refresh_bm25_index(db: Session) -> int:
    """
    Reload all successfully processed document chunks
    from MySQL and rebuild the BM25 index.
    """

    chunks = (
        db.query(DocumentChunk)
        .join(
            Document,
            Document.document_id == DocumentChunk.document_id,
        )
        .filter(
            Document.status == "processed"
        )
        .order_by(
            DocumentChunk.document_id,
            DocumentChunk.chunk_index,
        )
        .all()
    )

    return bm25_service.build_index(chunks)
