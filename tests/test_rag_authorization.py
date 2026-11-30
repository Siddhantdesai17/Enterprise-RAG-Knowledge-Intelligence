
from types import SimpleNamespace

import pytest

from app.agents import nodes


class FakeQuery:
    def __init__(self, documents):
        self.documents = documents

    def filter(self, *args, **kwargs):
        return self

    def all(self):
        return self.documents


class FakeSession:
    def __init__(self, documents):
        self.documents = documents

    def query(self, model):
        return FakeQuery(self.documents)

    def close(self):
        pass


def make_document(
    document_id,
    uploaded_by,
    department,
    access_level="employee",
):
    return SimpleNamespace(
        document_id=document_id,
        uploaded_by=uploaded_by,
        department=department,
        access_level=access_level,
    )


def make_result(document_id):
    return {
        "source": f"{document_id}.pdf",
        "content": f"Confidential content for {document_id}",
        "metadata": {
            "document_id": document_id,
            "source_filename": f"{document_id}.pdf",
            "department": "Finance",
            "access_level": "employee",
        },
    }


@pytest.fixture
def finance_user():
    return {
        "id": 10,
        "email": "finance@example.com",
        "role": "employee",
        "department": "Finance",
    }


def install_fake_database(monkeypatch, documents):
    fake_session = FakeSession(documents)

    monkeypatch.setattr(
        nodes,
        "SessionLocal",
        lambda: fake_session,
    )


def test_rag_allows_same_department_document(
    monkeypatch,
    finance_user,
):
    document = make_document(
        "DOC-FIN-001",
        "other@example.com",
        "Finance",
    )

    install_fake_database(monkeypatch, [document])

    results = nodes.filter_authorized_documents(
        [make_result("DOC-FIN-001")],
        finance_user,
    )

    assert len(results) == 1
    assert results[0]["metadata"]["document_id"] == "DOC-FIN-001"


def test_rag_blocks_other_department_document(
    monkeypatch,
    finance_user,
):
    document = make_document(
        "DOC-HR-001",
        "hr@example.com",
        "HR",
    )

    install_fake_database(monkeypatch, [document])

    results = nodes.filter_authorized_documents(
        [make_result("DOC-HR-001")],
        finance_user,
    )

    assert results == []


def test_rag_allows_document_owner(
    monkeypatch,
    finance_user,
):
    document = make_document(
        "DOC-OWN-001",
        "finance@example.com",
        "HR",
    )

    install_fake_database(monkeypatch, [document])

    results = nodes.filter_authorized_documents(
        [make_result("DOC-OWN-001")],
        finance_user,
    )

    assert len(results) == 1


def test_rag_allows_public_document(
    monkeypatch,
    finance_user,
):
    document = make_document(
        "DOC-PUBLIC-001",
        "admin@example.com",
        "HR",
        "public",
    )

    install_fake_database(monkeypatch, [document])

    results = nodes.filter_authorized_documents(
        [make_result("DOC-PUBLIC-001")],
        finance_user,
    )

    assert len(results) == 1


def test_rag_blocks_document_missing_from_mysql(
    monkeypatch,
    finance_user,
):
    install_fake_database(monkeypatch, [])

    results = nodes.filter_authorized_documents(
        [make_result("DOC-MISSING-001")],
        finance_user,
    )

    assert results == []


def test_rag_blocks_unauthorized_content_from_mixed_results(
    monkeypatch,
    finance_user,
):
    documents = [
        make_document(
            "DOC-FIN-001",
            "other@example.com",
            "Finance",
        ),
        make_document(
            "DOC-HR-001",
            "hr@example.com",
            "HR",
        ),
        make_document(
            "DOC-PUBLIC-001",
            "admin@example.com",
            "HR",
            "public",
        ),
    ]

    install_fake_database(monkeypatch, documents)

    results = nodes.filter_authorized_documents(
        [
            make_result("DOC-FIN-001"),
            make_result("DOC-HR-001"),
            make_result("DOC-PUBLIC-001"),
        ],
        finance_user,
    )

    returned_ids = {
        result["metadata"]["document_id"]
        for result in results
    }

    assert returned_ids == {
        "DOC-FIN-001",
        "DOC-PUBLIC-001",
    }

    assert "DOC-HR-001" not in returned_ids


def test_rag_requires_user_context():
    with pytest.raises(
        RuntimeError,
        match="Authenticated retrieval requires valid user context.",
    ):
        nodes.require_user_context({
            "authorization_required": True,
        })
