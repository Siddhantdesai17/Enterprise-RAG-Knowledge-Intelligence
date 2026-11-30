
import json
import logging
import time
from pathlib import Path
from statistics import mean
from typing import Any

from app.agents.state import AgentState
from app.evaluation.service import RAGEvaluationService

logger = logging.getLogger(__name__)

DEFAULT_DATASET_PATH = (
    Path(__file__).parent / "datasets" / "rag_benchmark.json"
)


def load_benchmark_dataset(
    dataset_path: str | Path = DEFAULT_DATASET_PATH,
) -> list[dict[str, Any]]:
    """Load and validate benchmark questions."""

    path = Path(dataset_path)

    if not path.exists():
        raise FileNotFoundError(
            f"Benchmark dataset not found: {path}"
        )

    with path.open("r", encoding="utf-8") as file:
        dataset = json.load(file)

    if not isinstance(dataset, list) or not dataset:
        raise ValueError(
            "Benchmark dataset must be a non-empty JSON list."
        )

    required_fields = {
        "id",
        "question",
        "reference_answer",
        "relevant_chunk_ids",
    }

    for index, item in enumerate(dataset):
        if not isinstance(item, dict):
            raise ValueError(  # noqa: TRY004
                f"Dataset item {index} must be an object."
            )

        missing = required_fields - item.keys()

        if missing:
            raise ValueError(
                f"Dataset item {index} is missing fields: {missing}"
            )

    return dataset


def _extract_chunk_ids(
    documents: list[dict[str, Any]],
) -> set[str]:
    """Extract chunk IDs from reranked retrieval results."""

    chunk_ids = set()

    for document in documents:
        chunk_id = document.get("chunk_id")

        if chunk_id is None:
            metadata = document.get("metadata", {})
            chunk_id = metadata.get("chunk_id")

        if chunk_id is not None:
            chunk_ids.add(str(chunk_id))

    return chunk_ids


def _extract_contexts(
    result: dict[str, Any],
) -> list[str]:
    """Extract text from reranked documents for evaluation."""

    contexts = []

    documents = result.get("reranked_documents", [])

    for document in documents:
        content = (
            document.get("document")
            or document.get("text")
            or document.get("content")
        )

        if isinstance(content, str) and content.strip():
            contexts.append(content.strip())

    if not contexts:
        for source in result.get("sources", []):
            content = source.get("content")

            if isinstance(content, str) and content.strip():
                contexts.append(content.strip())

    return contexts


def _calculate_retrieval_hit_rate(
    expected_chunk_ids: list[str],
    retrieved_chunk_ids: set[str],
) -> float:
    """Return 1.0 if at least one expected chunk was retrieved."""

    if not expected_chunk_ids:
        return 0.0

    expected = {
        str(chunk_id) for chunk_id in expected_chunk_ids
    }

    return float(
        bool(expected.intersection(retrieved_chunk_ids))
    )


class RAGBenchmark:
    """
    Executes benchmark questions through the existing LangGraph
    pipeline and evaluates retrieval and answer quality.
    """

    def __init__(
        self,
        agent_graph: Any,
        evaluation_service: RAGEvaluationService | None = None,
    ):
        self.agent_graph = agent_graph
        self.evaluation_service = (
            evaluation_service or RAGEvaluationService()
        )

    def run(
        self,
        dataset_path: str | Path = DEFAULT_DATASET_PATH,
    ) -> dict[str, Any]:

        dataset = load_benchmark_dataset(dataset_path)

        question_results = []

        for item in dataset:
            benchmark_id = item["id"]
            question = item["question"]
            reference_answer = item["reference_answer"]
            expected_chunk_ids = item["relevant_chunk_ids"]

            logger.info(
                "Running benchmark %s: %s",
                benchmark_id,
                question,
            )

            initial_state: AgentState = {
                "query": question,
                "rewritten_query": question,
                "retrieval_attempts": 0,
                "retrieved_documents": [],
                "graph_documents": [],
                "combined_documents": [],
                "reranked_documents": [],
                "context": "",
                "sufficient_context": False,
                "answer": "",
                "sources": [],
            }

            start_time = time.perf_counter()

            try:
                result = self.agent_graph.invoke(initial_state)

                latency_seconds = (
                    time.perf_counter() - start_time
                )

                answer = result.get("answer", "")

                reranked_documents = result.get(
                    "reranked_documents", []
                )

                retrieved_chunk_ids = _extract_chunk_ids(
                    reranked_documents
                )

                hit_rate = _calculate_retrieval_hit_rate(
                    expected_chunk_ids,
                    retrieved_chunk_ids,
                )

                contexts = _extract_contexts(result)

                evaluation = None

                if answer and contexts:
                    evaluation = self.evaluation_service.evaluate(
                        question=question,
                        answer=answer,
                        contexts=contexts,
                        reference_answer=reference_answer,
                    )

                question_results.append(
                    {
                        "id": benchmark_id,
                        "question": question,
                        "answer": answer,
                        "latency_seconds": round(
                            latency_seconds, 4
                        ),
                        "retrieval_hit_rate": hit_rate,
                        "expected_chunk_ids": expected_chunk_ids,
                        "retrieved_chunk_ids": sorted(
                            retrieved_chunk_ids
                        ),
                        "retrieval_attempts": result.get(
                            "retrieval_attempts", 0
                        ),
                        "evaluation": evaluation,
                        "status": "success",
                    }
                )

            except Exception as error:
                logger.exception(
                    "Benchmark failed for %s",
                    benchmark_id,
                )

                latency_seconds = (
                    time.perf_counter() - start_time
                )

                question_results.append(
                    {
                        "id": benchmark_id,
                        "question": question,
                        "latency_seconds": round(
                            latency_seconds, 4
                        ),
                        "status": "failed",
                        "error": str(error),
                    }
                )

        successful_results = [
            item
            for item in question_results
            if item["status"] == "success"
        ]

        hit_rates = [
            item["retrieval_hit_rate"]
            for item in successful_results
        ]

        latencies = [
            item["latency_seconds"]
            for item in successful_results
        ]

        summary = {
            "total_questions": len(dataset),
            "successful_questions": len(successful_results),
            "failed_questions": (
                len(dataset) - len(successful_results)
            ),
            "retrieval_hit_rate": (
                round(mean(hit_rates), 4)
                if hit_rates else 0.0
            ),
            "average_latency_seconds": (
                round(mean(latencies), 4)
                if latencies else 0.0
            ),
        }

        return {
            "summary": summary,
            "results": question_results,
        }
