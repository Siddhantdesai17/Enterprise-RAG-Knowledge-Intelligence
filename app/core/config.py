
from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized application configuration."""

    APP_NAME: str = "Enterprise RAG Knowledge Intelligence Platform"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_PREFIX: str = "/api/v1"

    # LLM
    LLM_PROVIDER: str = "groq"
    LLM_MODEL: str = "openai/gpt-oss-120b"
    GROQ_API_KEY: str | None = None

    # Embeddings
    EMBEDDING_PROVIDER: str = "sentence-transformers"
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"

    # Vector database
    VECTOR_DB: str = "chroma"
    CHROMA_DB_DIR: str = "./data/chroma"

    # MySQL
    DATABASE_URL: str = ""

    # Redis (currently disabled)
    REDIS_ENABLED: bool = False
    REDIS_URL: str | None = None

    # Authentication
    JWT_SECRET_KEY: str = "change-this-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # CORS
    CORS_ORIGINS: str = (
        "http://localhost:5173,"
        "http://127.0.0.1:5173"
    )

    # File uploads
    MAX_FILE_SIZE_MB: int = 25
    ALLOWED_FILE_TYPES: str = "pdf,docx,txt,html,csv,xlsx"

    # LangSmith
    LANGCHAIN_TRACING_V2: bool = False
    LANGCHAIN_API_KEY: str | None = None
    LANGCHAIN_PROJECT: str = "enterprise-rag"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @model_validator(mode="after")
    def validate_production_settings(self):
        if self.ENVIRONMENT.lower() == "production":

            if self.DEBUG:
                raise ValueError(
                    "DEBUG must be False in production."
                )

            if not self.GROQ_API_KEY:
                raise ValueError(
                    "GROQ_API_KEY is required in production."
                )

            if not self.DATABASE_URL.startswith(
                "mysql+pymysql://"
            ):
                raise ValueError(
                    "Production DATABASE_URL must use mysql+pymysql."
                )

            if (
                not self.JWT_SECRET_KEY
                or self.JWT_SECRET_KEY == "change-this-in-production"
                or len(self.JWT_SECRET_KEY) < 32
            ):
                raise ValueError(
                    "Production JWT_SECRET_KEY must be a "
                    "strong secret containing at least 32 characters."
                )

        return self

    @property
    def allowed_file_extensions(self) -> list[str]:
        return [
            extension.strip().lower()
            for extension in self.ALLOWED_FILE_TYPES.split(",")
            if extension.strip()
        ]

    @property
    def max_file_size_bytes(self) -> int:
        return self.MAX_FILE_SIZE_MB * 1024 * 1024

    @property
    def allowed_cors_origins(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
