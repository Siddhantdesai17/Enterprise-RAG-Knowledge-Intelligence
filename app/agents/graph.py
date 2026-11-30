
from langgraph.graph import END, START, StateGraph

from app.agents.nodes import (
    build_context,
    check_context,
    combine_retrieval_results,
    generate_answer,
    rerank_documents,
    retrieve_documents,
    retrieve_graph_documents,
    rewrite_query,
)
from app.agents.state import AgentState


def route_after_context_check(state: AgentState) -> str:
    """
    Routing for the existing normal RAG graph.
    """

    if state.get("sufficient_context", False):
        return "generate_answer"

    attempts = state.get("retrieval_attempts", 0)

    if attempts < 2:
        return "retry"

    return "generate_answer"


def route_after_retrieval_check(state: AgentState) -> str:
    """
    Routing for the retrieval-only graph.
    Stop after sufficient context or after two retrieval attempts.
    """

    if state.get("sufficient_context", False):
        return "done"

    attempts = state.get("retrieval_attempts", 0)

    if attempts < 2:
        return "retry"

    return "done"


def add_retrieval_nodes(
    graph: StateGraph,
    hybrid_retriever,
    graph_retriever,
    reranker,
):
    """
    Register the shared retrieval and context-building nodes.
    """

    graph.add_node("rewrite_query", rewrite_query)

    graph.add_node(
        "retrieve_documents",
        lambda state: retrieve_documents(
            state,
            hybrid_retriever,
        ),
    )

    graph.add_node(
        "retrieve_graph_documents",
        lambda state: retrieve_graph_documents(
            state,
            graph_retriever,
        ),
    )

    graph.add_node(
        "combine_retrieval_results",
        combine_retrieval_results,
    )

    graph.add_node(
        "rerank_documents",
        lambda state: rerank_documents(
            state,
            reranker,
        ),
    )

    graph.add_node("build_context", build_context)

    graph.add_node("check_context", check_context)


def add_retrieval_edges(graph: StateGraph):
    """
    Register the shared retrieval pipeline edges.
    """

    graph.add_edge(START, "rewrite_query")

    graph.add_edge(
        "rewrite_query",
        "retrieve_documents",
    )

    graph.add_edge(
        "retrieve_documents",
        "retrieve_graph_documents",
    )

    graph.add_edge(
        "retrieve_graph_documents",
        "combine_retrieval_results",
    )

    graph.add_edge(
        "combine_retrieval_results",
        "rerank_documents",
    )

    graph.add_edge(
        "rerank_documents",
        "build_context",
    )

    graph.add_edge(
        "build_context",
        "check_context",
    )


def create_agent_graph(
    hybrid_retriever,
    graph_retriever,
    reranker,
):
    """
    Existing normal RAG graph.
    Retrieves context and generates the complete answer.
    """

    graph = StateGraph(AgentState)

    add_retrieval_nodes(
        graph,
        hybrid_retriever,
        graph_retriever,
        reranker,
    )

    graph.add_node(
        "generate_answer",
        generate_answer,
    )

    add_retrieval_edges(graph)

    graph.add_conditional_edges(
        "check_context",
        route_after_context_check,
        {
            "generate_answer": "generate_answer",
            "retry": "rewrite_query",
        },
    )

    graph.add_edge("generate_answer", END)

    return graph.compile()


def create_retrieval_graph(
    hybrid_retriever,
    graph_retriever,
    reranker,
):
    """
    Retrieval-only graph for streaming chat.

    It performs retrieval, reranking, context building,
    and retry logic, but does not generate the answer.
    """

    graph = StateGraph(AgentState)

    add_retrieval_nodes(
        graph,
        hybrid_retriever,
        graph_retriever,
        reranker,
    )

    add_retrieval_edges(graph)

    graph.add_conditional_edges(
        "check_context",
        route_after_retrieval_check,
        {
            "done": END,
            "retry": "rewrite_query",
        },
    )

    return graph.compile()
