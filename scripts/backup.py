import json
import os
import subprocess
import tempfile
import zipfile
from datetime import datetime
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy.engine import make_url


ROOT = Path(__file__).resolve().parent.parent
BACKUP_ROOT = ROOT / "backups"

MYSQLDUMP = Path(
    r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe"
)

DATA_DIRECTORIES = [
    ROOT / "data" / "chroma",
    ROOT / "data" / "uploads",
    ROOT / "data" / "processed",
]


def option_value(value):
    """Escape a value for a quoted MySQL option-file entry."""
    value = str(value or "")
    value = value.replace("\\", "\\\\").replace('"', '\\"')
    value = value.replace("\r", "\\r").replace("\n", "\\n")
    return f'"{value}"'


def create_mysql_backup(destination):
    if not MYSQLDUMP.is_file():
        raise FileNotFoundError(f"mysqldump not found: {MYSQLDUMP}")

    env = dotenv_values(ROOT / ".env")
    database_url = env.get("DATABASE_URL")

    if not database_url:
        raise RuntimeError("DATABASE_URL was not found in the project .env file.")

    url = make_url(database_url)

    if not url.drivername.startswith("mysql"):
        raise RuntimeError("The configured DATABASE_URL is not a MySQL URL.")

    if not url.database:
        raise RuntimeError("The MySQL database name is missing from DATABASE_URL.")

    option_lines = [
        "[client]",
        f"user={option_value(url.username or '')}",
        f"password={option_value(url.password or '')}",
        f"host={option_value(url.host or 'localhost')}",
        f"port={url.port or 3306}",
        "default-character-set=utf8mb4",
    ]

    fd, option_path = tempfile.mkstemp(suffix=".cnf", prefix="rag-mysql-")
    os.close(fd)

    try:
        Path(option_path).write_text(
            "\n".join(option_lines) + "\n",
            encoding="utf-8",
        )

        dump_path = destination / f"{url.database}.sql"

        command = [
            str(MYSQLDUMP),
            f"--defaults-extra-file={option_path}",
            "--single-transaction",
            "--quick",
            "--routines",
            "--triggers",
            "--events",
            "--databases",
            url.database,
        ]

        with dump_path.open("wb") as output:
            result = subprocess.run(
                command,
                stdout=output,
                stderr=subprocess.PIPE,
                check=False,
            )

        if result.returncode != 0:
            dump_path.unlink(missing_ok=True)
            error = result.stderr.decode("utf-8", errors="replace")
            raise RuntimeError(f"mysqldump failed: {error}")

        if dump_path.stat().st_size == 0:
            raise RuntimeError("MySQL dump was created but is empty.")

        return {
            "database": url.database,
            "file": dump_path.name,
            "size_bytes": dump_path.stat().st_size,
        }

    finally:
        Path(option_path).unlink(missing_ok=True)


def create_rag_archive(destination):
    archive_path = destination / "rag-data.zip"
    file_count = 0

    with zipfile.ZipFile(
        archive_path,
        mode="w",
        compression=zipfile.ZIP_DEFLATED,
        compresslevel=6,
    ) as archive:
        for directory in DATA_DIRECTORIES:
            if not directory.is_dir():
                raise FileNotFoundError(
                    f"Required persistent data directory is missing: {directory}"
                )

            for file_path in directory.rglob("*"):
                if file_path.is_file():
                    archive.write(
                        file_path,
                        arcname=file_path.relative_to(ROOT),
                    )
                    file_count += 1

    if file_count == 0:
        raise RuntimeError("The RAG data archive contains no files.")

    return {
        "file": archive_path.name,
        "size_bytes": archive_path.stat().st_size,
        "source_file_count": file_count,
    }


def main():
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    destination = BACKUP_ROOT / timestamp
    destination.mkdir(parents=True, exist_ok=False)

    print(f"Backup destination: {destination.relative_to(ROOT)}")

    print("\n[1/3] Creating MySQL backup...")
    mysql_info = create_mysql_backup(destination)
    print(f"MySQL backup created: {mysql_info['file']}")

    print("\n[2/3] Temporarily stopping the backend for a consistent RAG data copy...")
    stopped = False

    try:
        subprocess.run(
            ["docker", "compose", "stop", "enterprise-rag-backend"],
            cwd=ROOT,
            check=True,
        )
        stopped = True

        rag_info = create_rag_archive(destination)
        print(f"RAG data archive created: {rag_info['file']}")

    finally:
        if stopped:
            print("\nRestarting backend...")
            subprocess.run(
                ["docker", "compose", "start", "enterprise-rag-backend"],
                cwd=ROOT,
                check=True,
            )

    manifest = {
        "created_at": datetime.now().astimezone().isoformat(),
        "project": "Enterprise-RAG-Knowledge-Intelligence",
        "mysql": mysql_info,
        "rag_data": rag_info,
    }

    manifest_path = destination / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, indent=2),
        encoding="utf-8",
    )

    print("\n[3/3] Backup completed.")
    print(f"Backup folder: {destination}")
    print(f"Manifest: {manifest_path}")
    print("\nKeep this backup folder safe. Do not edit its contents.")


if __name__ == "__main__":
    main()
