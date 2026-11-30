
import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database.connection import get_db
from app.evaluation.benchmark import RAGBenchmark
from app.evaluation.repository import (
    get_evaluation_run_details,
    get_evaluation_runs,
    save_benchmark_results,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/evaluation",
    tags=["RAG Evaluation"],
)


@router.post("/run")
async def run_rag_benchmark(
    request: Request,
    db: Session = Depends(get_db),  # noqa: B008
):
    """
    Execute a benchmark and persist its results in MySQL.
    """

    agent_graph = getattr(
        request.app.state,
        "agent_graph",
        None,
    )

    if agent_graph is None:
        raise HTTPException(
            status_code=503,
            detail="RAG agent is not initialized.",
        )

    try:
        benchmark = RAGBenchmark(
            agent_graph=agent_graph,
        )

        results = await run_in_threadpool(benchmark.run)

        run_id = await run_in_threadpool(
            save_benchmark_results,
            db,
            results,
        )

        return {
            "message": "Benchmark completed and saved successfully.",
            "run_id": run_id,
            "summary": results.get("summary", {}),
            "results": results.get("results", []),
        }

    except Exception as error:
        logger.exception("RAG benchmark execution or persistence failed.")

        raise HTTPException(
            status_code=500,
            detail="Unable to execute or save RAG benchmark. Check application logs.",
        ) from error


@router.get("/history")
def evaluation_history(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),  # noqa: B008
):
    """
    Retrieve recent benchmark execution history.
    """

    runs = get_evaluation_runs(
        db=db,
        limit=limit,
    )

    return {
        "total_runs": len(runs),
        "runs": [
            {
                "run_id": run.id,
                "total_questions": run.total_questions,
                "successful_questions": run.successful_questions,
                "failed_questions": run.failed_questions,
                "retrieval_hit_rate": run.retrieval_hit_rate,
                "average_latency_seconds": run.average_latency_seconds,
                "created_at": run.created_at,
            }
            for run in runs
        ],
    }


@router.get("/history/{run_id}")
def evaluation_run_details(
    run_id: int,
    db: Session = Depends(get_db),  # noqa: B008
):
    """
    Retrieve a benchmark run and all its question-level results.
    """

    run = get_evaluation_run_details(
        db=db,
        run_id=run_id,
    )

    if run is None:
        raise HTTPException(
            status_code=404,
            detail=f"Evaluation run {run_id} not found.",
        )

    return {
        "run_id": run.id,
        "total_questions": run.total_questions,
        "successful_questions": run.successful_questions,
        "failed_questions": run.failed_questions,
        "retrieval_hit_rate": run.retrieval_hit_rate,
        "average_latency_seconds": run.average_latency_seconds,
        "created_at": run.created_at,
        "results": [
            {
                "benchmark_id": result.benchmark_id,
                "question": result.question,
                "answer": result.answer,
                "status": result.status,
                "latency_seconds": result.latency_seconds,
                "retrieval_hit_rate": result.retrieval_hit_rate,
                "faithfulness_score": result.faithfulness_score,
                "answer_relevancy_score": result.answer_relevancy_score,
                "context_precision_score": result.context_precision_score,
                "context_recall_score": result.context_recall_score,
                "expected_chunk_ids": result.expected_chunk_ids,
                "retrieved_chunk_ids": result.retrieved_chunk_ids,
                "evaluation_details": result.evaluation_details,
                "error_message": result.error_message,
            }
            for result in run.results
        ],
    }
