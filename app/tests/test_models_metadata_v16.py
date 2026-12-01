"""V16 model metadata tests: card_assignees and the removal of cards.assignee_id (no database)."""
import pytest
import sqlalchemy as sa

from env_helpers import make_unit_app

pytestmark = pytest.mark.unit


@pytest.fixture(scope="module")
def tables():
    make_unit_app()
    from app.extensions import db

    return db.metadata.tables


def test_cards_has_no_assignee_column_index_or_foreign_key(tables):
    cards = tables["cards"]
    assert "assignee_id" not in cards.columns
    assert "ix_cards_assignee_id" not in {index.name for index in cards.indexes}
    assert "fk_cards_users" not in {c.name for c in cards.constraints}


def test_card_assignees_has_the_named_foreign_keys_and_the_partial_unique_index(tables):
    table = tables["card_assignees"]
    assert {c.name for c in table.constraints if isinstance(c, sa.ForeignKeyConstraint)} == {
        "fk_card_assignees_cards",
        "fk_card_assignees_users",
    }
    by_name = {index.name: index for index in table.indexes}
    assert set(by_name) == {
        "ix_card_assignees_card_id",
        "ix_card_assignees_user_id",
        "uq_card_assignees_card_user_active",
    }
    unique = by_name["uq_card_assignees_card_user_active"]
    assert unique.unique and [c.name for c in unique.columns] == ["card_id", "user_id"]
    assert "is_deleted = false" in str(unique.dialect_options["postgresql"]["where"])
