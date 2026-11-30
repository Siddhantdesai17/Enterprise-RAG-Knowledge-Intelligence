
import logging
from typing import Any

from sqlalchemy.orm import Session

from app.database.models import EvaluationResult, EvaluationRun

logger = logging.getLogger(__name__)


def _get_metric_score(
    evaluation: dict[str, Any],
    metric_name: str,
) -> float | None:
    """
    Extract a metric score from the evaluation dictionary.
    Supports both numeric scores and dictionaries containing a score.
    """

    metric = evaluation.get(metric_name)

    if metric is None:
        return None

    if isinstance(metric, dict):
        metric = metric.get("score")

    try:
        return float(metric) if metric is not None else None
    except (TypeError, ValueError):
        return None


def save_benchmark_results(
    db: Session,
    benchmark_results: dict[str, Any],
) -> int:
    """
    Persist one benchmark execution and its question-level results.
    Returns the generated evaluation run ID.
    """

    summary = benchmark_results.get("summary", {})
    question_results = benchmark_results.get("results", [])

    if not isinstance(question_results, list):
        raise ValueError("Benchmark results must contain a results list.")  # noqa: TRY004

    evaluation_run = EvaluationRun(
        total_questions=summary.get("total_questions", len(question_results)),
        successful_questions=summary.get("successful_questions", 0),
        failed_questions=summary.get("failed_questions", 0),
        retrieval_hit_rate=summary.get("average_retrieval_hit_rate", 0.0),
        average_latency_seconds=summary.get("average_latency_seconds", 0.0),
    )

    try:
        db.add(evaluation_run)
        db.flush()

        for item in question_results:
            evaluation = item.get("evaluation") or {}

            result = EvaluationResult(
                run_id=evaluation_run.id,
                benchmark_id=item.get("benchmark_id", "UNKNOWN"),
                question=item.get("question", ""),
                answer=item.get("answer"),
                status=item.get("status", "unknown"),
                latency_seconds=item.get("latency_seconds", 0.0),
                retrieval_hit_rate=item.get("retrieval_hit_rate"),
                faithfulness_score=_get_metric_score(
                    evaluation, "faithfulness"
                ),
                answer_relevancy_score=_get_metric_score(
                    evaluation, "answer_relevancy"
                ),
                context_precision_score=_get_metric_score(
                    evaluation, "context_precision"
                ),
                context_recall_score=_get_metric_score(
                    evaluation, "context_recall"
                ),
                expected_chunk_ids=item.get("expected_chunk_ids"),
                retrieved_chunk_ids=item.get("retrieved_chunk_ids"),
                evaluation_details=evaluation,
                error_message=item.get("error"),
            )

            db.add(result)

        db.commit()

        logger.info(
            "Saved evaluation run %s with %s question results.",
            evaluation_run.id,
            len(question_results),
        )

        return evaluation_run.id

    except Exception:
        db.rollback()
        logger.exception("Failed to save benchmark results.")
        raise


def get_evaluation_runs(
    db: Session,
    limit: int = 20,
) -> list[EvaluationRun]:
    """
    Return recent benchmark executions.
    """

    return (
        db.query(EvaluationRun)
        .order_by(EvaluationRun.created_at.desc())
        .limit(limit)
        .all()
    )


def get_evaluation_run_details(
    db: Session,
    run_id: int,
) -> EvaluationRun | None:
    """
    Return one benchmark execution with its question-level results.
    """

    return (
        db.query(EvaluationRun)
        .filter(EvaluationRun.id == run_id)
        .first()
    )
