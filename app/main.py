
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy import text

from app.agents.graph import (
    create_agent_graph,
    create_retrieval_graph,
)
from app.api.chat_router import router as chat_router
from app.api.conversation_router import router as conversation_router
from app.api.dashboard_router import router as dashboard_router
from app.api.knowledge_graph_router import (
    router as knowledge_graph_router,
)
from app.auth.router import router as auth_router
from app.core.config import settings
from app.core.exception_handlers import global_exception_handler
from app.core.logging_config import setup_logging
from app.core.monitoring import monitoring_middleware
from app.core.rate_limit import security_middleware
from app.database.connection import SessionLocal, engine
from app.evaluation.router import router as evaluation_router
from app.ingestion.router import router as document_router
from app.Knowledge_graph.graph_retriever import GraphRetriever
from app.rag.hybrid_retriever import HybridRetriever
from app.rag.retriever import VectorRetriever
from app.reranker.service import Reranker
from app.search.bm25_service import (
    bm25_service,
    refresh_bm25_index,
)

from .database.init_db import initialize_database

setup_logging()

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):

    logger.info("=" * 60)
    logger.info("Starting Enterprise RAG Platform")
    logger.info("Environment: %s", settings.ENVIRONMENT)
    logger.info("Version: %s", settings.APP_VERSION)
    logger.info("LLM Provider: %s", settings.LLM_PROVIDER)
    logger.info("LLM Model: %s", settings.LLM_MODEL)
    logger.info(
        "Embedding Model: %s",
        settings.EMBEDDING_MODEL,
    )
    logger.info("Vector DB: %s", settings.VECTOR_DB)
    logger.info("Redis Enabled: %s", settings.REDIS_ENABLED)

    # 1. Initialize MySQL tables
    initialize_database()

    logger.info("Database initialized successfully.")

    # 2. Build BM25 index from existing MySQL chunks
    try:

        with SessionLocal() as db:

            total_chunks = refresh_bm25_index(db)

        logger.info(
            "BM25 startup indexing completed. Chunks: %s",
            total_chunks,
        )

    except Exception:

        logger.exception(
            "BM25 startup indexing failed."
        )

    logger.info("=" * 60)


    # 3. Initialize RAG services

    logger.info("Initializing RAG services.")

    vector_retriever = VectorRetriever()

    hybrid_retriever = HybridRetriever(
        vector_retriever=vector_retriever,
        bm25_service=bm25_service,
    )

    graph_retriever = GraphRetriever()

    reranker = Reranker()

    # 4. Compile LangGraph workflow

    # 4. Compile normal LangGraph workflow

    app.state.agent_graph = create_agent_graph(
    hybrid_retriever=hybrid_retriever,
    graph_retriever=graph_retriever,
    reranker=reranker,
)

    app.state.retrieval_graph = create_retrieval_graph(
        hybrid_retriever=hybrid_retriever,
        graph_retriever=graph_retriever,
        reranker=reranker,
    )


    yield

    logger.info("Enterprise RAG Platform shutting down.")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "Enterprise RAG Knowledge Intelligence Platform "
        "for secure document ingestion, intelligent retrieval, "
        "and grounded AI generation."
    ),
    lifespan=lifespan,
)

app.middleware("http")(security_middleware)
app.middleware("http")(monitoring_middleware)
app.add_exception_handler(Exception, global_exception_handler)

from fastapi.middleware.cors import CORSMiddleware

cors_origins = settings.allowed_cors_origins



app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


app.include_router(
    document_router,
    prefix=settings.API_PREFIX,
)

app.include_router(
    chat_router,
    prefix=f"{settings.API_PREFIX}/chat",
)

app.include_router(
    conversation_router,
    prefix=settings.API_PREFIX,
)

app.include_router(
    evaluation_router,
    prefix=settings.API_PREFIX,
)

app.include_router(
    dashboard_router,
    prefix=settings.API_PREFIX,
)

app.include_router(
    knowledge_graph_router,
    prefix=settings.API_PREFIX,
)

app.include_router(
    auth_router,
    prefix=settings.API_PREFIX,
)

@app.get("/")
async def root():

    return {
        "application": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "status": "running",
    }


@app.get("/health")
async def health_check():

    return {
        "status": "healthy",
        "environment": settings.ENVIRONMENT,
    }


@app.get("/health/database")
async def database_health():

    try:

        with engine.connect() as connection:

            connection.execute(
                text("SELECT 1")
            )

        return {
            "database": "mysql",
            "status": "healthy",
        }

    except Exception:

        logger.exception(
            "Database health check failed"
        )

        return {
            "database": "mysql",
            "status": "unhealthy",
        }