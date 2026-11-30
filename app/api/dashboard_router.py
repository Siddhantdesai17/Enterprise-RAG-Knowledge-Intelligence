
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.database.models import (
    Document,
    DocumentChunk,
    EvaluationRun,
)

router = APIRouter(
    prefix="/dashboard",
    tags=["Dashboard"],
)


@router.get("/overview")
def get_dashboard_overview(
    db: Session = Depends(get_db),  # noqa: B008
):
    total_documents = (
        db.query(func.count(Document.id)).scalar() or 0
    )

    total_chunks = (
        db.query(func.count(DocumentChunk.id)).scalar() or 0
    )

    total_evaluation_runs = (
        db.query(func.count(EvaluationRun.id)).scalar() or 0
    )

    average_retrieval_hit_rate = (
        db.query(func.avg(EvaluationRun.retrieval_hit_rate)).scalar()
    )

    return {
        "total_documents": total_documents,
        "total_chunks": total_chunks,
        "total_evaluation_runs": total_evaluation_runs,
        "average_retrieval_hit_rate": (
            float(average_retrieval_hit_rate)
            if average_retrieval_hit_rate is not None
            else None
        ),
    }
