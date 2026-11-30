from pathlib import Path

from docx import Document


def extract_text_from_docx(file_path: str) -> str:
    """
    Extract text from a DOCX document.
    """

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"File not found: {file_path}"
        )

    document = Document(path)

    text_parts = []

    for paragraph in document.paragraphs:

        text = paragraph.text.strip()

        if text:
            text_parts.append(text)

    return "\n".join(text_parts)