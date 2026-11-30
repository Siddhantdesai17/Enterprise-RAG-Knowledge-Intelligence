
from typing import Any, TypedDict


class AgentState(TypedDict, total=False):

    query: str
    rewritten_query: str

    # Authenticated user context
    user_context: dict[str, Any]
    authorization_required: bool

    # Retrieval results
    retrieved_documents: list[dict[str, Any]]
    graph_documents: list[dict[str, Any]]
    combined_documents: list[dict[str, Any]]

    # Reranking
    reranked_documents: list[dict[str, Any]]

    # Context
    context: str
    sufficient_context: bool

    # Execution
    retrieval_attempts: int

    # Output
    answer: str
    sources: list[dict[str, Any]]
