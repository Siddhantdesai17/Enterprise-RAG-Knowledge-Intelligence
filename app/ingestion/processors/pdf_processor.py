from pathlib import Path

import fitz


def extract_text_from_pdf(file_path: str) -> str:
    """"Extrats text from a pdf Document."""

    path=Path(file_path)

    if not path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")

    text_parts=[]

    with fitz.open(path) as document:
        for page_number, page in enumerate(
            document,
            start=1,
        ):
            text=page.get_text("text")

            if text:
                text_parts.append(
                    f"\n[Page {page_number}]\n{text}"
                )

    return "\n".join(text_parts)

