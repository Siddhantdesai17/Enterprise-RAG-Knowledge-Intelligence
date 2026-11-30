import re


def clean_text(text: str) -> str:
    """
    Normalize extracted document text.
    """

    if not text:
        return ""

    # Normalize line endings
    text = text.replace(
        "\r\n",
        "\n",
    )

    # Replace tabs with spaces
    text = text.replace(
        "\t",
        " ",
    )

    # Remove excessive spaces
    text = re.sub(
        r"[ ]{2,}",
        " ",
        text,
    )

    # Remove excessive blank lines
    text = re.sub(
        r"\n{3,}",
        "\n\n",
        text,
    )

    return text.strip()