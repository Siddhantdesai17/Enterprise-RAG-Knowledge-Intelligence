# Enterprise RAG Knowledge Intelligence Platform

An enterprise-oriented Retrieval-Augmented Generation (RAG) platform for intelligent document search, contextual question answering, and knowledge discovery with access-controlled retrieval.

## Overview

The platform combines hybrid information retrieval, semantic search, reranking, graph-based retrieval, and LLM-powered answer generation to help users query organizational documents.

It provides a web interface, REST APIs, user authentication, document management, conversation history, RAG evaluation, and knowledge graph exploration.

## Key Features

- **Document ingestion:** Upload, extract, process, and index documents.
- **Hybrid retrieval:** Combine BM25 keyword retrieval with vector similarity search.
- **Reciprocal Rank Fusion:** Merge retrieval rankings.
- **Reranking:** Use a CrossEncoder to improve the relevance of retrieved passages.
- **Graph-based retrieval:** Explore document relationships and connected knowledge.
- **Agentic RAG:** Use LangGraph to orchestrate retrieval and answer-generation workflows.
- **LLM integration:** Generate contextual answers using Groq.
- **Access control:** Authentication, JWT-based sessions, and document-level authorization.
- **Conversation management:** Create, retrieve, rename, and delete conversations.
- **Evaluation:** Measure faithfulness, answer relevance, context precision, context recall, retrieval hit rate, and latency.
- **Knowledge graph:** Explore entities and their relationships.
- **Deployment:** Docker Compose and GitHub Actions automation.
- **Security visibility:** Container vulnerability reports and software bill of materials (SBOM).

## Technology Stack

| Layer | Technologies |
|---|---|
| Backend | Python, FastAPI |
| Frontend | React, Vite |
| LLM | Groq |
| Orchestration | LangGraph |
| Retrieval | BM25, vector search, RRF |
| Reranking | Sentence Transformers CrossEncoder |
| Embeddings | all-MiniLM-L6-v2 |
| Vector database | ChromaDB |
| Relational database | MySQL |
| Authentication | JWT |
| Deployment | Docker, Docker Compose |
| CI/CD | GitHub Actions |
| Security | Trivy, SBOM generation |

## RAG Workflow

1. Upload a document.
2. Extract and clean document text.
3. Split text into overlapping chunks.
4. Generate embeddings and index the chunks.
5. Retrieve relevant passages using keyword and vector retrieval.
6. Merge rankings using Reciprocal Rank Fusion.
7. Retrieve connected information when graph retrieval is relevant.
8. Rerank candidate passages.
9. Generate a grounded response using the LLM.
10. Return the answer with available source information.

## Architecture

See:
- [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Document Ingestion](docs/architecture/DOCUMENT_INGESTION.md)
- [RAG Retrieval Pipeline](docs/architecture/RAG_RETRIEVAL_PIPELINE.md)

## Local Development

### Backend

```powershell
uv sync --frozen
uv run uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

### Frontend

```powershell
cd frontend
npm ci
npm run dev
```

### API Documentation

Once the backend is running:

- Swagger UI: http://localhost:8001/docs
- OpenAPI schema: http://localhost:8001/openapi.json
- Health: http://localhost:8001/health

## Docker Deployment

The project supports Docker Compose deployment.

```powershell
docker compose config --quiet
docker compose up -d --no-build
docker compose ps
```

Local deployment endpoints:

- Frontend: http://localhost:8080
- Backend: http://localhost:8001
- API documentation: http://localhost:8001/docs

See [Deployment Guide](DEPLOYMENT.md).

## CI/CD

GitHub Actions workflows provide:

- Backend automated tests.
- Frontend linting and production builds.
- Docker image publishing to GitHub Container Registry.
- Container vulnerability scanning.
- SBOM generation and downloadable workflow artifacts.

See [CI/CD Documentation](docs/deployment/CI_CD.md).

## Security

The application implements JWT authentication and access-controlled document retrieval.

Container vulnerability reports are generated using Trivy, and SBOM artifacts are produced for the backend and frontend images.

See [Security Documentation](docs/security/SECURITY.md).

## Evaluation

The evaluation module tracks:

- Faithfulness
- Answer relevancy
- Context precision
- Context recall
- Retrieval hit rate
- Response latency

## Project Repository

[GitHub Repository](https://github.com/Siddhantdesai17/Enterprise-RAG-Knowledge-Intelligence)

## Future Improvements

- Isolated backup restoration automation.
- Retrieval and response optimization.
- Frontend bundle optimization.
- Additional evaluation datasets and regression benchmarks.
- Production monitoring and observability integrations.
