"""Property test: who receives the `assignment` Notification (create and update)."""
import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from assignee_helpers import notifications_of
from helpers import assert_envelope

DB_SETTINGS = settings(
    max_examples=40,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
)
POOL = 9
_indexes = st.sets(st.integers(min_value=0, max_value=POOL), max_size=10)


@pytest.mark.unit
# Feature: kano, Property 89: Assignment Notification recipients
@settings(max_examples=300, deadline=None)
@given(
    added=st.sets(st.uuids(), max_size=10),
    actor=st.uuids(),
    include_actor=st.booleans(),
)
def test_property_pure_rule_is_added_minus_the_actor_sorted(added, actor, include_actor):
    from app.blueprints.notifications.service.notification_service import assignment_recipients

    if include_actor:
        added = added | {actor}
    result = assignment_recipients(added, actor)
    assert result == sorted(added - {actor}, key=str)
    assert actor not in result and len(result) == len(set(result))


@pytest.mark.e2e
# Feature: kano, Property 89: Assignment Notification recipients
@DB_SETTINGS
@given(previous=_indexes, new=_indexes, actor_index=st.integers(min_value=0, max_value=POOL), data=st.data())
def test_property_update_notifies_exactly_new_users_except_the_actor(
    app, client, auth_header, make_board, make_member, make_column, make_card,
    reset_database, previous, new, actor_index, data,
):
    reset_database()
    board = make_board()
    pool = [board.owner] + [make_member(board).member for _ in range(POOL)]
    actor = pool[actor_index]
    column = make_column(board)
    card = make_card(column, assignees=[pool[i] for i in sorted(previous)])
    order = data.draw(st.permutations(sorted(new)))
    wanted = [str(pool[i].user_id) for i in order]
    assert_envelope(
        client.patch(f"/api/cards/{card.card_id}", json={"assignee_ids": wanted}, headers=auth_header(actor)), 200
    )
    expected = {pool[i].user_id for i in new - previous} - {actor.user_id}
    got = notifications_of(app)
    assert sorted(str(r[0]) for r in got) == sorted(str(u) for u in expected)
    assert all(r[1] == "assignment" and r[2] == card.card_id for r in got)


@pytest.mark.e2e
# Feature: kano, Property 89: Assignment Notification recipients
@DB_SETTINGS
@given(new=_indexes, actor_index=st.integers(min_value=0, max_value=POOL))
def test_property_create_notifies_every_assignee_except_the_actor(
    app, client, auth_header, make_board, make_member, make_column, reset_database, new, actor_index,
):
    reset_database()
    board = make_board()
    pool = [board.owner] + [make_member(board).member for _ in range(POOL)]
    actor = pool[actor_index]
    column = make_column(board)
    body = {"title": "Created", "assignee_ids": [str(pool[i].user_id) for i in sorted(new)]}
    card = assert_envelope(
        client.post(f"/api/columns/{column.column_id}/cards", json=body, headers=auth_header(actor)), 201
    )
    expected = {pool[i].user_id for i in new} - {actor.user_id}
    got = notifications_of(app)
    assert sorted(str(r[0]) for r in got) == sorted(str(u) for u in expected)
    assert all(str(r[2]) == card["card_id"] for r in got)


@pytest.mark.e2e
def test_other_field_changes_and_a_patch_without_assignee_ids_create_none(
    app, client, auth_header, make_board, make_member, make_column, make_card
):
    board = make_board()
    member = make_member(board).member
    card = make_card(make_column(board), assignees=[member])
    headers = auth_header(board.owner)
    for body in ({"title": "Renamed"}, {"status": "URGENT", "labels": ["x"]}, {"assignee_ids": [str(member.user_id)]}):
        assert_envelope(client.patch(f"/api/cards/{card.card_id}", json=body, headers=headers), 200)
    assert notifications_of(app) == []
