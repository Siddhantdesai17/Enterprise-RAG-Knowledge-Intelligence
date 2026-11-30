from pathlib import Path

from app.ingestion.processors.csv_processor import (
    extract_text_from_csv,
)
from app.ingestion.processors.docx_processor import (
    extract_text_from_docx,
)
from app.ingestion.processors.html_processor import (
    extract_text_from_html,
)
from app.ingestion.processors.pdf_processor import (
    extract_text_from_pdf,
)
from app.ingestion.processors.text_processor import (
    extract_text_from_txt,
)
from app.ingestion.processors.xlsx_processor import (
    extract_text_from_xlsx,
)

PROCESSORS = {
    "pdf": extract_text_from_pdf,
    "docx": extract_text_from_docx,
    "txt": extract_text_from_txt,
    "html": extract_text_from_html,
    "csv": extract_text_from_csv,
    "xlsx": extract_text_from_xlsx,
}


def extract_text(
    file_path: str,
    file_type: str | None = None,
) -> str:
    """
    Select the appropriate processor
    based on file type.
    """

    if file_type is None:

        file_type = (
            Path(file_path)
            .suffix
            .lower()
            .lstrip(".")
        )

    file_type = file_type.lower()

    processor = PROCESSORS.get(file_type)

    if processor is None:
        raise ValueError(
            f"No processor available for "
            f"file type: {file_type}"
        )

    return processor(file_path)