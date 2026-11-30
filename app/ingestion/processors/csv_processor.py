from pathlib import Path

import pandas as pd


def extract_text_from_csv(file_path: str) -> str:
    """
    Convert CSV data into text suitable
    for downstream RAG processing.
    """

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"File not found: {file_path}"
        )

    dataframe = pd.read_csv(path)

    return dataframe.to_csv(
        index=False
    )