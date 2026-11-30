from pathlib import Path

import pandas as pd


def extract_text_from_xlsx(file_path: str) -> str:
    """
    Extract data from all Excel sheets.
    """

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"File not found: {file_path}"
        )

    excel_file = pd.ExcelFile(path)

    text_parts = []

    for sheet_name in excel_file.sheet_names:

        dataframe = pd.read_excel(
            path,
            sheet_name=sheet_name,
        )

        text_parts.append(
            f"\n[Sheet: {sheet_name}]\n"
        )

        text_parts.append(
            dataframe.to_csv(index=False)
        )

    return "\n".join(text_parts)