"""Property tests: replace semantics of `assignee_ids` and the order independence of the request."""
import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from assignee_helpers import assignee_rows
from helpers import assert_envelope

pytestmark = pytest.mark.e2e

DB_SETTINGS = settings(
    max_examples=40,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
)
POOL = 9  # nine members plus the admin make ten assignable Users


def build(make_board, make_member, make_column, make_card, make_assignee, initial, earlier):
    """A Board with a pool of writers; the Card starts with `initial` and has `earlier` removed."""
    board = make_board()
    pool = [board.owner] + [make_member(board).member for _ in range(POOL)]
    column = make_column(board)
    card = make_card(column, assignees=[pool[i] for i in sorted(initial)])
    for i in sorted(earlier):
        make_assignee(card, pool[i], deleted=True)
    return board, pool, card


_indexes = st.sets(st.integers(min_value=0, max_value=POOL), max_size=10)


# Feature: kano, Property 86: Replace semantics of `assignee_ids`
@DB_SETTINGS
@given(initial=_indexes, earlier=_indexes, new=_indexes, data=st.data())
def test_property_patch_makes_the_assignee_set_exactly_the_list(
    app, client, auth_header, make_board, make_member, make_column, make_card, make_assignee,
    reset_database, initial, earlier, new, data,
):
    reset_database()
    earlier = earlier - initial  # a User is not both active and (earlier) removed in the setup
    board, pool, card = build(
        make_board, make_member, make_column, make_card, make_assignee, initial, earlier
    )
    before = {r["user_id"]: r for r in assignee_rows(app, card.card_id)}
    order = data.draw(st.permutations(sorted(new)))
    wanted = [pool[i].user_id for i in order]
    response = client.patch(
        f"/api/cards/{card.card_id}",
        json={"assignee_ids": [str(u) for u in wanted]},
        headers=auth_header(board.owner),
    )
    body = assert_envelope(response, 200)
    after = {r["user_id"]: r for r in assignee_rows(app, card.card_id)}
    assert set(after) == set(wanted)  # the non-deleted users equal the list
    assert {a["user_id"] for a in body["assignees"]} == {str(u) for u in wanted}
    assert len(body["assignees"]) == len(wanted)
    for user_id in set(after) & set(before):  # kept rows are untouched
        assert after[user_id]["card_assignee_id"] == before[user_id]["card_assignee_id"]
        assert after[user_id]["created_at"] == before[user_id]["created_at"]
    every_row = assignee_rows(app, card.card_id, include_deleted=True)
    for user_id in set(before) - set(after):  # removed rows are soft deleted with a deleted_at
        rows = [r for r in every_row if r["user_id"] == user_id and r["card_assignee_id"] == before[user_id]["card_assignee_id"]]
        assert len(rows) == 1 and rows[0]["is_deleted"] and rows[0]["deleted_at"] is not None
    for user_id in set(after) - set(before):  # new users get a new row, also after an earlier removal
        assert after[user_id]["card_assignee_id"] not in {r["card_assignee_id"] for r in every_row if r["is_deleted"]}


# Feature: kano, Property 86: Replace semantics of `assignee_ids`
@DB_SETTINGS
@given(initial=_indexes, earlier=_indexes)
def test_property_empty_list_clears_and_an_absent_field_changes_nothing(
    app, client, auth_header, make_board, make_member, make_column, make_card, make_assignee,
    reset_database, initial, earlier,
):
    reset_database()
    board, pool, card = build(
        make_board, make_member, make_column, make_card, make_assignee, initial, earlier - initial
    )
    headers = auth_header(board.owner)
    rows_before = assignee_rows(app, card.card_id, include_deleted=True)
    body = assert_envelope(client.patch(f"/api/cards/{card.card_id}", json={"title": "T"}, headers=headers), 200)
    assert {a["user_id"] for a in body["assignees"]} == {str(pool[i].user_id) for i in initial}
    assert assignee_rows(app, card.card_id, include_deleted=True) == rows_before
    body = assert_envelope(
        client.patch(f"/api/cards/{card.card_id}", json={"assignee_ids": []}, headers=headers), 200
    )
    assert body["assignees"] == [] and assignee_rows(app, card.card_id) == []


# Feature: kano, Property 87: The assignee diff and the stored order do not depend on the request order
@DB_SETTINGS
@given(initial=_indexes, new=_indexes, data=st.data())
def test_property_stored_and_response_order_do_not_depend_on_the_request_order(
    app, client, auth_header, make_board, make_member, make_column, make_card, make_assignee,
    reset_database, initial, new, data,
):
    reset_database()
    board, pool, card = build(
        make_board, make_member, make_column, make_card, make_assignee, initial, set()
    )
    twin = make_card(make_column(board), assignees=[pool[i] for i in sorted(initial)])
    headers = auth_header(board.owner)
    first = data.draw(st.permutations(sorted(new)))
    second = data.draw(st.permutations(sorted(new)))
    results = []
    for target, order in ((card, first), (twin, second)):
        body = assert_envelope(
            client.patch(
                f"/api/cards/{target.card_id}",
                json={"assignee_ids": [str(pool[i].user_id) for i in order]},
                headers=headers,
            ),
            200,
        )
        stored = [r["user_id"] for r in assignee_rows(app, target.card_id)]
        assert [a["user_id"] for a in body["assignees"]] == [str(u) for u in stored]
        added = [u for u in stored if u not in {pool[i].user_id for i in initial}]
        assert added == sorted(added, key=str)  # one created_at per request: ties break by user_id
        results.append(set(stored))
    assert results[0] == results[1] == {pool[i].user_id for i in new}
