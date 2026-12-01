"""Property test: assignees must be writers of the Board, and a rejection changes nothing."""
import uuid

import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from assignee_helpers import (
    active_user_ids,
    card_snapshot,
    notifications_of,
    soft_delete_membership,
)
from helpers import assert_envelope

pytestmark = pytest.mark.e2e

DB_SETTINGS = settings(
    max_examples=40,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
)
ROLES = ("manager", "member", "guest", "none", "removed")
WRITER_ROLES = {"admin", "manager", "member"}
OTHER_FIELDS = {
    "title": "Changed title",
    "description": "Changed description",
    "due_date": "2031-02-03",
    "labels": ["changed"],
    "status": "IN_PROGRESS",
}


def membership_queries(counter):
    """Statements that look up many users in board_memberships (the helper's single query)."""
    return [s for s in counter.statements if "board_memberships.user_id IN" in s]


# Feature: kano, Property 85: Assignees must be writers of the Board, and a rejection changes nothing
@DB_SETTINGS
@given(
    roles=st.lists(st.sampled_from(ROLES), max_size=7),
    unknown=st.integers(min_value=0, max_value=2),
    with_admin=st.booleans(),
    update=st.booleans(),
    data=st.data(),
)
def test_property_a_request_is_accepted_iff_every_assignee_is_a_writer(
    app, client, auth_header, make_user, make_board, make_member, make_column, make_card,
    query_counter, reset_database, roles, unknown, with_admin, update, data,
):
    reset_database()
    board = make_board()
    admin = board.owner
    column = make_column(board)
    candidates = []  # (user id, is a writer)
    for role in roles:
        user = make_user()
        if role in ("manager", "member", "guest"):
            make_member(board, user, role)
        elif role == "removed":
            make_member(board, user, "member")
            soft_delete_membership(app, board.board_id, user.user_id)
        candidates.append((user.user_id, role in ("manager", "member")))
    candidates += [(uuid.uuid4(), False) for _ in range(unknown)]
    if with_admin:
        candidates.append((admin.user_id, True))
    candidates = data.draw(st.permutations(candidates))
    wanted = [str(user_id) for user_id, _ in candidates]
    expect_ok = all(is_writer for _, is_writer in candidates)
    headers = auth_header(admin)

    if update:
        body = {**OTHER_FIELDS, "assignee_ids": wanted}
        card = make_card(column, title="Original", assignees=[admin])
        before = card_snapshot(app, card.card_id)
        with query_counter() as counter:
            response = client.patch(f"/api/cards/{card.card_id}", json=body, headers=headers)
    else:
        body = {**{k: v for k, v in OTHER_FIELDS.items() if k != "status"}, "assignee_ids": wanted}
        with query_counter() as counter:
            response = client.post(f"/api/columns/{column.column_id}/cards", json=body, headers=headers)

    expected_queries = 1 if wanted else 0
    if expect_ok:
        data_out = assert_envelope(response, 200 if update else 201)
        assert {a["user_id"] for a in data_out["assignees"]} == set(wanted)
        assert data_out["title"] == "Changed title"
        assert len(membership_queries(counter)) == expected_queries
    else:
        message = assert_envelope(response, 400)
        assert "assignee_ids" in message
        assert len(membership_queries(counter)) == expected_queries
        assert notifications_of(app) == []
        if update:
            assert card_snapshot(app, card.card_id) == before
        else:
            from sqlalchemy import func, select

            from app.blueprints.cards.schema import Card
            from app.extensions import db

            with app.app_context():
                assert db.session.execute(select(func.count()).select_from(Card)).scalar_one() == 0
    if update and expect_ok:
        assert active_user_ids(app, card.card_id) == {uuid.UUID(v) for v in wanted}
