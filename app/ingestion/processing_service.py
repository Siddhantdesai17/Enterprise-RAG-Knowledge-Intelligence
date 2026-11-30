
import logging
from pathlib import Path

from sqlalchemy.orm import Session

from app.database.models import Document, DocumentChunk
from app.embeddings.indexing_service import (
    generate_embeddings_for_document,
)
from app.ingestion.chunk_service import create_document_chunks
from app.ingestion.processors.factory import extract_text
from app.search.bm25_service import refresh_bm25_index
from app.vectorstore.chroma import ChromaService

logger = logging.getLogger(__name__)

PROCESSED_DIR = Path("data/processed")


def process_document(
    document: Document,
    db: Session,
) -> Document:
    """
    Extract, chunk, embed and index a document.

    Processing flow:
        1. Extract text using the processor factory.
        2. Save extracted text.
        3. Create and persist chunks in MySQL.
        4. Generate embeddings.
        5. Store chunks and embeddings in ChromaDB.
        6. Update document processing status.
    """

    try:
        # Mark document as processing.
        document.status = "processing"
        document.processing_error = None
        db.commit()
        db.refresh(document)

        logger.info(
            "Starting document processing: %s",
            document.document_id,
        )

        # 1. Extract text using the existing processor factory.
        cleaned_text = extract_text(
            file_path=document.file_path,
            file_type=document.file_type,
        )

        if not cleaned_text or not cleaned_text.strip():
            raise ValueError(
                "No readable text was extracted from the document."
            )

        # 2. Save extracted text.
        PROCESSED_DIR.mkdir(
            parents=True,
            exist_ok=True,
        )

        processed_file_path = (
            PROCESSED_DIR
            / f"{document.document_id}.txt"
        )

        processed_file_path.write_text(
            cleaned_text,
            encoding="utf-8",
        )

        document.processed_text_path = str(
            processed_file_path
        )
        document.text_length = len(cleaned_text)

        # 3. Remove previous chunks/vectors if this is a retry.
        # This prevents duplicate indexing on reprocessing.
        vectorstore = ChromaService()

        vectorstore.delete_document(
            document.document_id
        )

        db.query(DocumentChunk).filter(
            DocumentChunk.document_id
            == document.document_id
        ).delete(
            synchronize_session=False
        )
        db.commit()

        # 4. Create and persist fresh MySQL chunks.
        chunks = create_document_chunks(
            document=document,
            cleaned_text=cleaned_text,
            db=db,
        )

        if not chunks:
            raise ValueError(
                "No chunks were created for this document."
            )

        # 5. Generate embeddings from the persisted chunks.
        embeddings = generate_embeddings_for_document(
            document_id=document.document_id,
            db=db,
        )

        if len(chunks) != len(embeddings):
            raise ValueError(
                "The number of embeddings does not match "
                "the number of document chunks."
            )

        # 6. Prepare ChromaDB data.
        chunk_ids = [
            chunk.chunk_id for chunk in chunks
        ]

        chunk_contents = [
            chunk.content for chunk in chunks
        ]

        metadatas = [
            {
                "document_id": chunk.document_id,
                "chunk_index": chunk.chunk_index,
                "department": (
                    chunk.department or "unassigned"
                ),
                "access_level": chunk.access_level,
                "source_filename": chunk.source_filename,
            }
            for chunk in chunks
        ]

        # 7. Store vectors in ChromaDB.
        vectorstore.add_document_chunks(
            chunk_ids=chunk_ids,
            chunks=chunk_contents,
            embeddings=embeddings,
            metadatas=metadatas,
        )

        # 8. Mark document as successfully processed.
        document.status = "processed"
        document.processing_error = None

        db.commit()
        db.refresh(document)

        logger.info(
            "Document processing completed: %s | Chunks: %s",
            document.document_id,
            len(chunks),
        )

        # Refresh BM25 after successful document processing.
        # A BM25 refresh failure should not mark the document
        # as failed because its MySQL and ChromaDB indexing
        # has already completed successfully.

        try:

            total_chunks = refresh_bm25_index(db)

            logger.info(
                "BM25 index refreshed successfully. Total chunks: %s",
                total_chunks,
            )

        except Exception:

            logger.exception(
                "BM25 refresh failed after document processing."
            )   

        return document

    except Exception as exc:
        logger.exception(
            "Document processing failed: %s",
            document.document_id,
        )

        # Roll back any pending SQL transaction.
        db.rollback()

        # Persist failure status and error details.
        try:
            failed_document = (
                db.query(Document)
                .filter(
                    Document.document_id
                    == document.document_id
                )
                .first()
            )

            if failed_document is not None:
                failed_document.status = "failed"
                failed_document.processing_error = str(exc)
                db.commit()

        except Exception:
            db.rollback()
            logger.exception(
                "Could not save document failure status."
            )

        raise
