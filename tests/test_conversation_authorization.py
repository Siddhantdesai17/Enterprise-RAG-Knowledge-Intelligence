
from types import SimpleNamespace

from app.auth.access import conversation_scope


class FakeQuery:

    def __init__(self):
        self.filters = []

    def filter(self, condition):
        self.filters.append(condition)
        return self


def test_admin_conversation_scope():
    query = FakeQuery()

    admin = SimpleNamespace(
        id=1,
        role="admin",
    )

    result = conversation_scope(query, admin)

    assert result is query
    assert len(query.filters) == 0


def test_employee_conversation_scope():
    query = FakeQuery()

    employee = SimpleNamespace(
        id=10,
        role="employee",
    )

    result = conversation_scope(query, employee)

    assert result is query
    assert len(query.filters) == 1
