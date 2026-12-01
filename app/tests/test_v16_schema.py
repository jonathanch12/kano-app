"""Database-level V16 smoke tests: 10 tables, no `cards.assignee_id`, and the `card_assignees` objects."""
import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

pytestmark = pytest.mark.e2e

REVIEW_HINT = (
    "Review the hand-edited V16 migration (task 72.1) in app/migrations/versions/ and run "
    "`flask db upgrade` on the test database."
)
UNIQUE_VIOLATION = "23505"


def rows(app, sql, **params):
    from app.extensions import db

    with app.app_context():
        return db.session.execute(text(sql), params).all()


def execute(app, sql, **params):
    from app.extensions import db

    with app.app_context():
        try:
            db.session.execute(text(sql), params)
            db.session.commit()
            return None
        except DBAPIError as error:
            db.session.rollback()
            return error.orig.pgcode


def test_the_schema_has_exactly_the_ten_application_tables(app):
    tables = {name for (name,) in rows(app, "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")}
    assert tables - {"alembic_version"} == {
        "users", "boards", "board_memberships", "columns", "cards", "comments", "notifications",
        "checklist_items", "card_links", "card_assignees",
    }, REVIEW_HINT


def test_cards_has_no_assignee_id_column_and_no_assignee_index(app):
    columns = {name for (name,) in rows(app, "SELECT column_name FROM information_schema.columns WHERE table_name = 'cards'")}
    assert "assignee_id" not in columns, REVIEW_HINT
    indexes = {name for (name,) in rows(app, "SELECT indexname FROM pg_indexes WHERE tablename = 'cards'")}
    assert "ix_cards_assignee_id" not in indexes, REVIEW_HINT
    fks = {name for (name,) in rows(app, "SELECT conname FROM pg_constraint WHERE contype = 'f' AND conrelid = 'cards'::regclass")}
    assert "fk_cards_users" not in fks, REVIEW_HINT


def test_card_assignees_has_the_named_foreign_keys_and_indexes(app):
    fks = rows(
        app,
        "SELECT conname, confdeltype FROM pg_constraint WHERE contype = 'f' AND conrelid = 'card_assignees'::regclass",
    )
    assert {name for name, _ in fks} == {"fk_card_assignees_cards", "fk_card_assignees_users"}, REVIEW_HINT
    assert all(kind == "a" for _, kind in fks)  # NO ACTION, never ON DELETE CASCADE
    indexes = dict(rows(app, "SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'card_assignees'"))
    for name in ("ix_card_assignees_card_id", "ix_card_assignees_user_id", "uq_card_assignees_card_user_active"):
        assert name in indexes, f"index {name} is missing. {REVIEW_HINT}"
    unique = indexes["uq_card_assignees_card_user_active"]
    assert "UNIQUE" in unique and "is_deleted = false" in unique.replace("(", "").replace(")", ""), unique


def test_the_partial_unique_index_rejects_a_second_active_row_and_accepts_one_after_a_soft_delete(
    app, make_user, make_board, make_column, make_card
):
    board = make_board()
    user = make_user()
    card = make_card(make_column(board))
    insert = (
        "INSERT INTO card_assignees (card_assignee_id, card_id, user_id, created_at, updated_at) "
        "VALUES (:id, :card, :user, now(), now())"
    )
    params = {"card": card.card_id, "user": user.user_id}
    assert execute(app, insert, id=uuid.uuid4(), **params) is None
    assert execute(app, insert, id=uuid.uuid4(), **params) == UNIQUE_VIOLATION
    assert execute(
        app, "UPDATE card_assignees SET is_deleted = true, deleted_at = now() WHERE card_id = :card", card=card.card_id
    ) is None
    assert execute(app, insert, id=uuid.uuid4(), **params) is None  # a soft deleted row does not block
