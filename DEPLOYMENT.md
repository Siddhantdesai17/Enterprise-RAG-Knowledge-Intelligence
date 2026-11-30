
# Enterprise RAG Knowledge Intelligence
## Docker Deployment Guide

### Prerequisites
- Windows 11
- Docker Desktop with WSL2
- MySQL running on Windows
- Configured .env.docker file

### Start
docker compose up -d --build

### Verify
docker compose ps
docker compose logs --tail 100

### Access
Frontend: http://localhost:8080
Backend health: http://localhost:8001/health
API documentation: http://localhost:8001/docs

### Restart
docker compose restart

### Stop
docker compose stop

### Rebuild
docker compose up -d --build

### Persistent Data
- data/chroma
- data/uploads
- data/processed
- MySQL database: enterprise_rag

### Important
Never delete persistent data directories during normal deployment.
Never commit .env.docker or production secrets to Git.
