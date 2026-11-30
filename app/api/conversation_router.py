
import logging
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.auth.access import conversation_scope
from app.auth.dependencies import get_current_user
from app.database.connection import get_db
from app.database.models import ChatConversation, ChatMessage, User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/conversations", tags=["Chat Conversations"])


class ConversationCreateRequest(BaseModel):
    title: str = Field(default="New Conversation", min_length=1, max_length=255)


class ConversationUpdateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)


class ConversationResponse(BaseModel):
    conversation_id: str
    title: str
    created_at: datetime
    updated_at: datetime


class ChatMessageResponse(BaseModel):
    id: int
    role: str
    content: str
    sources: list[dict] | None = None
    created_at: datetime


class ConversationDetailResponse(BaseModel):
    conversation_id: str
    title: str
    created_at: datetime
    updated_at: datetime
    messages: list[ChatMessageResponse]


@router.post("", response_model=ConversationResponse, status_code=201)
def create_conversation(
    payload: ConversationCreateRequest,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    title = payload.title.strip() or "New Conversation"

    conversation = ChatConversation(
        conversation_id=uuid.uuid4().hex,
        title=title,
        user_id=user.id,
    )

    try:
        db.add(conversation)
        db.commit()
        db.refresh(conversation)
        return conversation
    except Exception as error:
        db.rollback()
        logger.exception("Failed to create conversation.")
        raise HTTPException(500, "Unable to create conversation.") from error


@router.get("", response_model=list[ConversationResponse])
def list_conversations(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    q: str | None = Query(default=None, max_length=255),
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    query = conversation_scope(db.query(ChatConversation), user)

    search_term = q.strip() if q else ""
    if search_term:
        pattern = f"%{search_term}%"
        query = (
            query.outerjoin(
                ChatMessage,
                ChatConversation.conversation_id == ChatMessage.conversation_id,
            )
            .filter(
                or_(
                    ChatConversation.title.ilike(pattern),
                    (
                        (ChatMessage.role == "user")
                        & ChatMessage.content.ilike(pattern)
                    ),
                )
            )
            .distinct()
        )

    return (
        query.order_by(ChatConversation.updated_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get("/{conversation_id}", response_model=ConversationDetailResponse)
def get_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    query = conversation_scope(
        db.query(ChatConversation)
        .options(selectinload(ChatConversation.messages)),
        user,
    )

    conversation = query.filter(
        ChatConversation.conversation_id == conversation_id
    ).first()

    if conversation is None:
        raise HTTPException(404, "Conversation not found.")

    return conversation


@router.patch("/{conversation_id}", response_model=ConversationResponse)
def update_conversation(
    conversation_id: str,
    payload: ConversationUpdateRequest,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    conversation = conversation_scope(
        db.query(ChatConversation), user
    ).filter(
        ChatConversation.conversation_id == conversation_id
    ).first()

    if conversation is None:
        raise HTTPException(404, "Conversation not found.")

    title = payload.title.strip()
    if not title:
        raise HTTPException(422, "Conversation title cannot be empty.")

    try:
        conversation.title = title
        conversation.updated_at = datetime.now(UTC)
        db.commit()
        db.refresh(conversation)
        return conversation
    except Exception as error:
        db.rollback()
        logger.exception("Failed to update conversation title.")
        raise HTTPException(500, "Unable to update conversation.") from error


@router.delete("/{conversation_id}", status_code=204)
def delete_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),  # noqa: B008
    user: User = Depends(get_current_user),  # noqa: B008
):
    conversation = conversation_scope(
        db.query(ChatConversation), user
    ).filter(
        ChatConversation.conversation_id == conversation_id
    ).first()

    if conversation is None:
        raise HTTPException(404, "Conversation not found.")

    try:
        db.delete(conversation)
        db.commit()
        return Response(status_code=204)
    except Exception as error:
        db.rollback()
        logger.exception("Failed to delete conversation.")
        raise HTTPException(500, "Unable to delete conversation.") from error
