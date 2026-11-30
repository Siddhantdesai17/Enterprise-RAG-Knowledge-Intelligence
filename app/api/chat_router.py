
import asyncio
import json
import logging
import re
import threading
import uuid
from datetime import UTC, datetime

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
)
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agents.nodes import build_answer_prompt
from app.auth.access import conversation_scope, is_admin
from app.auth.dependencies import get_current_user
from app.database.connection import SessionLocal, get_db
from app.database.models import (
    ChatConversation,
    ChatMessage,
    MessageFeedback,
    User,
)
from app.llm.service import LLMService

logger = logging.getLogger(__name__)

router = APIRouter()

# ---------------------------------------------------------
# ACTIVE GENERATION TRACKING
# ---------------------------------------------------------

ACTIVE_GENERATIONS: dict[str, threading.Event] = {}

GENERATION_OWNERS: dict[str, int] = {}

GENERATION_LOCK = threading.Lock()


# ---------------------------------------------------------
# REQUEST / RESPONSE MODELS
# ---------------------------------------------------------

class ChatRequest(BaseModel):
    question: str = Field(
        ...,
        min_length=3,
        max_length=2000,
    )

    conversation_id: str | None = None

    regenerate: bool = False


class ChatResponse(BaseModel):
    conversation_id: str
    question: str
    answer: str
    sources: list = []
    retrieval_attempts: int = 0


class FeedbackRequest(BaseModel):
    rating: str = Field(
        ...,
        pattern="^(positive|negative)$",
    )

    comment: str | None = Field(
        default=None,
        max_length=2000,
    )


# ---------------------------------------------------------
# USER CONTEXT
# ---------------------------------------------------------

def build_user_context(user: User) -> dict:
    """
    Pass only the required user information into LangGraph.
    Do not pass SQLAlchemy objects into graph state.
    """

    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "department": user.department,
    }


# ---------------------------------------------------------
# SSE HELPER
# ---------------------------------------------------------

def format_sse(event: str, data: dict) -> str:

    return (
        f"event: {event}\n"
        f"data: {json.dumps(data, ensure_ascii=False, default=str)}\n\n"
    )


# ---------------------------------------------------------
# SOURCE METADATA HELPERS
# ---------------------------------------------------------

def extract_page_number(text: str, metadata: dict):

    page = (
        metadata.get("page_number")
        or metadata.get("page")
        or metadata.get("page_num")
    )

    if page is not None:
        return page

    match = re.search(
        r"\[Page\s+(\d+)\]",
        text[:300],
        flags=re.IGNORECASE,
    )

    if match:
        return int(match.group(1))

    return None


def normalize_sources(sources: list) -> list:

    normalized = []
    seen = set()

    for source in sources or []:

        if not isinstance(source, dict):
            continue

        metadata = source.get("metadata") or {}

        if not isinstance(metadata, dict):
            metadata = {}

        content = (
            source.get("content")
            or source.get("text")
            or source.get("document")
            or ""
        )

        filename = (
            source.get("filename")
            or source.get("source_filename")
            or source.get("source")
            or metadata.get("source_filename")
            or metadata.get("filename")
            or "Knowledge Base Document"
        )

        chunk_id = (
            source.get("chunk_id")
            or metadata.get("chunk_id")
        )

        document_id = (
            source.get("document_id")
            or metadata.get("document_id")
        )

        page_number = extract_page_number(
            content,
            metadata,
        )

        identity = (
            str(filename),
            str(chunk_id),
            str(page_number),
        )

        if identity in seen:
            continue

        seen.add(identity)

        normalized.append({
            "source": filename,
            "filename": filename,
            "source_filename": filename,
            "document_id": document_id,
            "chunk_id": chunk_id,
            "page_number": page_number,
            "content": content,
            "metadata": metadata,
            "score": source.get(
                "rerank_score",
                source.get(
                    "score",
                    source.get("vector_score"),
                ),
            ),
            "vector_score": source.get("vector_score"),
            "keyword_score": source.get("keyword_score"),
            "rerank_score": source.get("rerank_score"),
            "source_type": metadata.get(
                "source_type",
                "document",
            ),
        })

    return normalized


# ---------------------------------------------------------
# CONVERSATION HELPERS
# ---------------------------------------------------------

def get_or_create_conversation(
    db: Session,
    conversation_id: str | None,
    question: str,
    user: User,
):

    if conversation_id:

        conversation = conversation_scope(
            db.query(ChatConversation),
            user,
        ).filter(
            ChatConversation.conversation_id == conversation_id
        ).first()

        if conversation is None:
            raise HTTPException(
                status_code=404,
                detail="Conversation not found.",
            )

        return conversation

    conversation = ChatConversation(
        conversation_id=str(uuid.uuid4()),
        title=question[:100],
        user_id=user.id,
    )

    db.add(conversation)
    db.commit()
    db.refresh(conversation)

    return conversation


# ---------------------------------------------------------
# MESSAGE PREPARATION
# ---------------------------------------------------------

def prepare_messages(
    db: Session,
    conversation: ChatConversation,
    question: str,
    regenerate: bool,
):

    if regenerate:

        previous_user_message = (
            db.query(ChatMessage)
            .filter(
                ChatMessage.conversation_id
                == conversation.conversation_id,
                ChatMessage.role == "user",
            )
            .order_by(ChatMessage.created_at.desc())
            .first()
        )

        if (
            not previous_user_message
            or previous_user_message.content.strip()
            != question.strip()
        ):
            raise HTTPException(
                status_code=409,
                detail=(
                    "The previous user message could not "
                    "be matched for regeneration."
                ),
            )

        previous_assistant_message = (
            db.query(ChatMessage)
            .filter(
                ChatMessage.conversation_id
                == conversation.conversation_id,
                ChatMessage.role == "assistant",
            )
            .order_by(ChatMessage.created_at.desc())
            .first()
        )

        if previous_assistant_message:

            previous_assistant_message.content = ""
            previous_assistant_message.sources = []

            db.commit()
            db.refresh(previous_assistant_message)

            return previous_assistant_message

    else:

        user_message = ChatMessage(
            conversation_id=conversation.conversation_id,
            role="user",
            content=question,
        )

        db.add(user_message)

        if not conversation.title:
            conversation.title = question[:100]

        conversation.updated_at = datetime.now(UTC)

        db.commit()

    assistant_message = ChatMessage(
        conversation_id=conversation.conversation_id,
        role="assistant",
        content="",
        sources=[],
    )

    db.add(assistant_message)
    db.commit()
    db.refresh(assistant_message)

    return assistant_message


# ---------------------------------------------------------
# NON-STREAMING CHAT QUERY
# ---------------------------------------------------------

@router.post(
    "/query",
    response_model=ChatResponse,
)
async def query_chat(
    payload: ChatRequest,
    request: Request,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):

    agent_graph = getattr(
        request.app.state,
        "agent_graph",
        None,
    )

    if agent_graph is None:
        raise HTTPException(
            status_code=503,
            detail="Agent graph is not initialized.",
        )

    conversation = get_or_create_conversation(
        db=db,
        conversation_id=payload.conversation_id,
        question=payload.question,
        user=user,
    )

    if payload.regenerate:

        previous_user = (
            db.query(ChatMessage)
            .filter(
                ChatMessage.conversation_id
                == conversation.conversation_id,
                ChatMessage.role == "user",
            )
            .order_by(ChatMessage.created_at.desc())
            .first()
        )

        if (
            not previous_user
            or previous_user.content.strip()
            != payload.question.strip()
        ):
            raise HTTPException(
                status_code=409,
                detail="Previous user message not found.",
            )

    else:

        db.add(
            ChatMessage(
                conversation_id=conversation.conversation_id,
                role="user",
                content=payload.question,
            )
        )

        conversation.updated_at = datetime.now(UTC)
        db.commit()

    try:

        result = await asyncio.to_thread(
            agent_graph.invoke,
            {
                "query": payload.question,
                "retrieval_attempts": 0,
                "retrieved_documents": [],
                "graph_documents": [],
                "combined_documents": [],
                "reranked_documents": [],
                "context": "",
                "sources": [],
                "answer": "",
                "authorization_required": True,
                "user_context": build_user_context(user),
            },
        )

        answer = result.get("answer", "")

        sources = normalize_sources(
            result.get("sources", [])
        )

        db.add(
            ChatMessage(
                conversation_id=conversation.conversation_id,
                role="assistant",
                content=answer,
                sources=sources,
            )
        )

        conversation.updated_at = datetime.now(UTC)

        db.commit()

        return ChatResponse(
            conversation_id=conversation.conversation_id,
            question=payload.question,
            answer=answer,
            sources=sources,
            retrieval_attempts=result.get(
                "retrieval_attempts",
                0,
            ),
        )

    except HTTPException:
        raise

    except Exception as exc:

        db.rollback()

        logger.exception("Chat query failed")

        raise HTTPException(
            status_code=500,
            detail="Unable to process the question.",
        ) from exc


# ---------------------------------------------------------
# STREAMING CHAT
# ---------------------------------------------------------

@router.post("/stream")
async def stream_chat(
    payload: ChatRequest,
    request: Request,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):

    retrieval_graph = getattr(
        request.app.state,
        "retrieval_graph",
        None,
    )

    if retrieval_graph is None:
        raise HTTPException(
            status_code=503,
            detail="Retrieval graph is not initialized.",
        )

    conversation = get_or_create_conversation(
        db=db,
        conversation_id=payload.conversation_id,
        question=payload.question,
        user=user,
    )

    assistant_message = prepare_messages(
        db=db,
        conversation=conversation,
        question=payload.question,
        regenerate=payload.regenerate,
    )

    generation_id = str(uuid.uuid4())

    cancel_event = threading.Event()

    with GENERATION_LOCK:
        ACTIVE_GENERATIONS[generation_id] = cancel_event
        GENERATION_OWNERS[generation_id] = user.id

    conversation_id = conversation.conversation_id
    assistant_message_id = assistant_message.id
    
    user_context = build_user_context(user)

    async def event_generator():

        queue = asyncio.Queue()
        loop = asyncio.get_running_loop()

        def publish(event_name, data):

            try:
                loop.call_soon_threadsafe(
                    queue.put_nowait,
                    (event_name, data),
                )
            except RuntimeError:
                pass

        def generation_worker():

            answer_parts = []
            sources = []
            retrieval_attempts = 0

            stream_iterator = None

            worker_db = SessionLocal()

            try:

                initial_state = {
                    "query": payload.question,
                    "retrieval_attempts": 0,
                    "retrieved_documents": [],
                    "graph_documents": [],
                    "combined_documents": [],
                    "reranked_documents": [],
                    "context": "",
                    "sources": [],
                    "answer": "",
                    "authorization_required": True,

                    "user_context": user_context,
                }

                result = retrieval_graph.invoke(
                    initial_state
                )

                retrieval_attempts = result.get(
                    "retrieval_attempts",
                    0,
                )

                sources = normalize_sources(
                    result.get("sources", [])
                )

                publish(
                    "sources",
                    {
                        "sources": sources,
                        "generation_id": generation_id,
                    },
                )

                if cancel_event.is_set():
                    return

                if not result.get("sufficient_context"):

                    answer = (
                        "I could not find sufficient "
                        "information in the available "
                        "knowledge base to answer this question."
                    )

                    answer_parts.append(answer)

                    publish(
                        "token",
                        {"token": answer},
                    )

                else:

                    prompt = build_answer_prompt(result)

                    stream_iterator = LLMService().stream(
                        prompt
                    )

                    for token in stream_iterator:

                        if cancel_event.is_set():
                            break

                        answer_parts.append(token)

                        publish(
                            "token",
                            {"token": token},
                        )

                answer = "".join(answer_parts)

                saved_message = (
                    worker_db.query(ChatMessage)
                    .filter(
                        ChatMessage.id == assistant_message_id
                    )
                    .first()
                )

                if saved_message:

                    saved_message.content = answer
                    saved_message.sources = sources

                    saved_conversation = (
                        worker_db.query(ChatConversation)
                        .filter(
                            ChatConversation.conversation_id
                            == conversation_id
                        )
                        .first()
                    )

                    if saved_conversation:
                        saved_conversation.updated_at = (
                            datetime.now(UTC)
                        )

                    worker_db.commit()

                publish(
                    "done",
                    {
                        "conversation_id": conversation_id,
                        "message_id": assistant_message_id,
                        "generation_id": generation_id,
                        "answer": answer,
                        "sources": sources,
                        "retrieval_attempts": retrieval_attempts,
                        "stopped": cancel_event.is_set(),
                    },
                )

            except Exception:

                worker_db.rollback()

                logger.exception(
                    "Streaming generation failed"
                )

                publish(
                    "error",
                    {
                        "message": (
                            "An error occurred while "
                            "generating the response."
                        ),
                        "generation_id": generation_id,
                    },
                )

            finally:

                if stream_iterator is not None:

                    close_method = getattr(
                        stream_iterator,
                        "close",
                        None,
                    )

                    if callable(close_method):
                        try:
                            close_method()
                        except Exception:
                            logger.exception(
                                "Unable to close LLM stream."
                            )

                worker_db.close()

                with GENERATION_LOCK:
                    ACTIVE_GENERATIONS.pop(
                        generation_id,
                        None,
                    )

                    GENERATION_OWNERS.pop(
                        generation_id,
                        None,
                    )

                publish(
                    "_worker_finished",
                    {},
                )

        worker = threading.Thread(
            target=generation_worker,
            daemon=True,
        )

        worker.start()

        yield format_sse(
            "start",
            {
                "conversation_id": conversation_id,
                "message_id": assistant_message_id,
                "generation_id": generation_id,
            },
        )

        try:

            while True:

                if await request.is_disconnected():

                    cancel_event.set()
                    break

                try:

                    event_name, data = await asyncio.wait_for(
                        queue.get(),
                        timeout=0.25,
                    )

                except TimeoutError:
                    continue

                if event_name == "_worker_finished":
                    break

                yield format_sse(
                    event_name,
                    data,
                )

        finally:

            cancel_event.set()

            if worker.is_alive():
                logger.info(
                    "Generation cancellation requested: %s",
                    generation_id,
                )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------
# STOP GENERATION
# ---------------------------------------------------------

@router.post("/stop/{generation_id}")
def stop_generation(
    generation_id: str,
    user: User = Depends(get_current_user),  # noqa: B008
):

    with GENERATION_LOCK:

        cancel_event = ACTIVE_GENERATIONS.get(
            generation_id
        )

        owner_id = GENERATION_OWNERS.get(
            generation_id
        )

        if cancel_event is None:
            return {
                "success": False,
                "message": "Generation is no longer active.",
            }

        if owner_id != user.id and not is_admin(user):
            raise HTTPException(
                status_code=404,
                detail="Generation not found.",
            )

        cancel_event.set()

    return {
        "success": True,
        "generation_id": generation_id,
        "message": "Generation cancellation requested.",
    }


# ---------------------------------------------------------
# FEEDBACK OWNERSHIP HELPER
# ---------------------------------------------------------

def get_owned_message(
    db: Session,
    message_id: int,
    user: User,
):

    query = (
        db.query(ChatMessage)
        .join(
            ChatConversation,
            ChatMessage.conversation_id
            == ChatConversation.conversation_id,
        )
        .filter(ChatMessage.id == message_id)
    )

    if not is_admin(user):
        query = query.filter(
            ChatConversation.user_id == user.id
        )

    message = query.first()

    if message is None:
        raise HTTPException(
            status_code=404,
            detail="Message not found.",
        )

    return message


# ---------------------------------------------------------
# SAVE MESSAGE FEEDBACK
# ---------------------------------------------------------

@router.put("/messages/{message_id}/feedback")
def save_message_feedback(
    message_id: int,
    payload: FeedbackRequest,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):

    get_owned_message(
        db=db,
        message_id=message_id,
        user=user,
    )

    feedback = (
        db.query(MessageFeedback)
        .filter(
            MessageFeedback.message_id == message_id
        )
        .first()
    )

    if feedback:

        feedback.rating = payload.rating
        feedback.comment = payload.comment
        feedback.updated_at = datetime.now(UTC)

    else:

        feedback = MessageFeedback(
            message_id=message_id,
            rating=payload.rating,
            comment=payload.comment,
        )

        db.add(feedback)

    try:

        db.commit()
        db.refresh(feedback)

        return {
            "success": True,
            "message_id": message_id,
            "rating": feedback.rating,
            "comment": feedback.comment,
        }

    except Exception as exc:

        db.rollback()

        logger.exception("Unable to save message feedback.")

        raise HTTPException(
            status_code=500,
            detail="Unable to save feedback.",
        ) from exc


# ---------------------------------------------------------
# DELETE MESSAGE FEEDBACK
# ---------------------------------------------------------

@router.delete("/messages/{message_id}/feedback")
def delete_message_feedback(
    message_id: int,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):

    # Confirm that the message belongs to this user.
    get_owned_message(
        db=db,
        message_id=message_id,
        user=user,
    )

    feedback = (
        db.query(MessageFeedback)
        .filter(
            MessageFeedback.message_id == message_id
        )
        .first()
    )

    if feedback is None:
        raise HTTPException(
            status_code=404,
            detail="Feedback not found.",
        )

    try:

        db.delete(feedback)
        db.commit()

        return {
            "success": True,
            "message": "Feedback deleted.",
        }

    except Exception as exc:

        db.rollback()

        logger.exception("Unable to delete message feedback.")

        raise HTTPException(
            status_code=500,
            detail="Unable to delete feedback.",
        ) from exc
