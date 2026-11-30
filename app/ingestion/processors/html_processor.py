from pathlib import Path

from bs4 import BeautifulSoup


def extract_text_from_html(file_path: str) -> str:
    """
    Extract readable text from HTML.
    """

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"File not found: {file_path}"
        )

    html_content = path.read_text(
        encoding="utf-8",
        errors="ignore",
    )

    soup = BeautifulSoup(
        html_content,
        "html.parser",
    )

    # Remove unnecessary elements
    for element in soup(
        ["script", "style", "noscript"]
    ):
        element.decompose()

    return soup.get_text(
        separator="\n",
        strip=True,
    )