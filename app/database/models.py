from datetime import datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.sql import func

from app.database.base import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    email = Column(
        String(255),
        unique=True,
        nullable=False,
        index=True,
    )

    full_name = Column(
        String(150),
        nullable=False,
    )

    hashed_password = Column(
        String(255),
        nullable=False,
    )

    role = Column(
        String(30),
        nullable=False,
        default="employee",
    )

    department = Column(
        String(100),
        nullable=True,
    )

    is_active = Column(
        Boolean,
        nullable=False,
        default=True,
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

class Document(Base):
    """
    Stores metadata for uploaded documents.
    """

    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    document_id: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
        index=True,
    )

    filename: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    file_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    file_path: Mapped[str] = mapped_column(
        String(500),
        nullable=False,
    )

    file_size: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(50),
        default="uploaded",
        nullable=False,
    )

    department: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    access_level: Mapped[str] = mapped_column(
        String(50),
        default="employee",
        nullable=False,
    )

    uploaded_by: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )
    processed_text_path: Mapped[str | None] = mapped_column(
    String(500),
    nullable=True,
    )

    text_length: Mapped[int] = mapped_column(
    Integer,
    default=0,
    nullable=False,
   )

    processing_error: Mapped[str | None] = mapped_column(
    Text,
    nullable=True,
   )
    chunks = relationship(
    "DocumentChunk",
    back_populates="document",
    cascade="all, delete-orphan",
   )

    
    @property
    def chunks_count(self) -> int:
        """
        Return the number of chunks belonging
        to this document.
        """
        return len(self.chunks)



class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True, index=True)

    chunk_id = Column(
        String(100),
        unique=True,
        nullable=False,
        index=True,
    )

    document_id = Column(
        String(100),
        ForeignKey("documents.document_id"),
        nullable=False,
        index=True,
    )

    chunk_index = Column(
        Integer,
        nullable=False,
    )

    content = Column(
        Text,
        nullable=False,
    )

    character_count = Column(
        Integer,
        nullable=False,
    )

    department = Column(
        String(100),
        nullable=True,
    )

    access_level = Column(
        String(50),
        nullable=False,
        default="employee",
    )

    source_filename = Column(
        String(255),
        nullable=False,
    )

    document = relationship(
        "Document",
        back_populates="chunks",
    )


class EvaluationRun(Base):
    """
    Stores summary information for each RAG benchmark execution.
    """

    __tablename__ = "evaluation_runs"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    total_questions: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    successful_questions: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    failed_questions: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    retrieval_hit_rate: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False,
    )

    average_latency_seconds: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    results = relationship(
        "EvaluationResult",
        back_populates="evaluation_run",
        cascade="all, delete-orphan",
    )


class EvaluationResult(Base):
    """
    Stores individual question-level RAG evaluation results.
    """

    __tablename__ = "evaluation_results"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    run_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("evaluation_runs.id"),
        nullable=False,
        index=True,
    )

    benchmark_id: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    question: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    answer: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
    )

    latency_seconds: Mapped[float] = mapped_column(
        Float,
        default=0.0,
        nullable=False,
    )

    retrieval_hit_rate: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    faithfulness_score: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    answer_relevancy_score: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    context_precision_score: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    context_recall_score: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    expected_chunk_ids: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True,
    )

    retrieved_chunk_ids: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True,
    )

    evaluation_details: Mapped[dict | None] = mapped_column(
        JSON,
        nullable=True,
    )

    error_message: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    evaluation_run = relationship(
        "EvaluationRun",
        back_populates="results",
    )


class ChatConversation(Base):
    """
    Stores individual chat conversations.
    """

    __tablename__ = "chat_conversations"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    conversation_id: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
        index=True,
    )

    title: Mapped[str] = mapped_column(
        String(255),
        default="New Conversation",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )

    messages = relationship(
        "ChatMessage",
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="ChatMessage.created_at",
    )
    
    user_id: Mapped[int | None] = mapped_column(
    Integer,
    ForeignKey("users.id"),
    nullable=True,
    index=True,
)

owner = relationship("User")


class ChatMessage(Base):
    """
    Stores user questions and assistant responses.
    """

    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    conversation_id: Mapped[str] = mapped_column(
        String(100),
        ForeignKey("chat_conversations.conversation_id"),
        nullable=False,
        index=True,
    )

    role: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    content: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    sources: Mapped[list | None] = mapped_column(
        JSON,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    conversation = relationship(
        "ChatConversation",
        back_populates="messages",
    )

    feedback = relationship(
    "MessageFeedback",
    back_populates="message",
    uselist=False,
    cascade="all, delete-orphan",
    )

class MessageFeedback(Base):
    __tablename__ = "message_feedback"

    id = Column(Integer, primary_key=True, index=True)

    message_id = Column(
        Integer,
        ForeignKey("chat_messages.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )

    rating = Column(String(20), nullable=False)
    comment = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    message = relationship("ChatMessage", back_populates="feedback")