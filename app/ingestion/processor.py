import logging
from pathlib import Path

import pymupdf

logger = logging.getLogger(__name__)


class DocumentProcessor:
    """
    Extracts and cleans text from supported documents.
    """

    def extract_text(self, file_path: str) -> str:
        """
        Extract text from a PDF document.
        """

        path = Path(file_path)

        if not path.exists():
            raise FileNotFoundError(
                f"Document not found: {file_path}"
            )

        logger.info(
            "Starting text extraction: %s",
            path.name
        )

        text_parts = []

        try:
            document = pymupdf.open(file_path)

            for page_number, page in enumerate(document, start=1):

                text = page.get_text()

                if text:
                    text_parts.append(text)

                logger.debug(
                    "Processed page %s",
                    page_number
                )

            document.close()

            text = "\n".join(text_parts)

            logger.info(
                "Text extraction completed. Characters: %s",
                len(text)
            )

            return self.clean_text(text)

        except Exception:
            logger.exception(
                "Failed to extract text from %s",
                file_path
            )
            raise

    @staticmethod
    def clean_text(text: str) -> str:
        """
        Basic text normalization.
        """

        if not text:
            return ""

        # Normalize line endings
        text = text.replace("\r\n", "\n")
        text = text.replace("\r", "\n")

        # Remove excessive spaces
        lines = []

        for line in text.split("\n"):
            line = " ".join(line.split())

            if line:
                lines.append(line)

        # Reconstruct text
        cleaned_text = "\n".join(lines)

        # Remove excessive blank lines
        while "\n\n\n" in cleaned_text:
            cleaned_text = cleaned_text.replace(
                "\n\n\n",
                "\n\n"
            )

        return cleaned_text.strip()