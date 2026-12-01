"""Property 71 (V16): GET /api/boards/<id> runs at most 6 statements and the assignees are right."""
import uuid

import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from assignee_helpers import seed_board
from helpers import assert_envelope

pytestmark = pytest.mark.perf

MAX_QUERIES = 6


@pytest.fixture
def team(make_user):
    return make_user(), [make_user() for _ in range(5)]


def fetch_board(client, auth_header, query_counter, owner, board_id):
    with query_counter() as counter:
        data = assert_envelope(client.get(f"/api/boards/{board_id}", headers=auth_header(owner)), 200)
    return data, counter


def all_cards(data):
    return [card for column in data["columns"] for card in column["cards"]]


def check_payload(data, expected):
    cards = all_cards(data)
    assert len(cards) == len(expected)
    for card in cards:
        assert "assignee" not in card and "assignee_id" not in card
        listed = [a["user_id"] for a in card["assignees"]]
        # created_at is shared, so the order is by user id; soft deleted rows are excluded
        assert listed == [str(u) for u in expected[uuid.UUID(card["card_id"])]]
        assert all(set(a) == {"user_id", "name"} and a["name"] for a in card["assignees"])
        assert card["checklist_total"] == 2 and card["link_count"] == 1


def test_10_and_500_cards_run_the_same_number_of_statements_at_most_six(
    app, client, auth_header, query_counter, team
):
    owner, members = team
    small_id, small_expected = seed_board(app, owner, members, cards=10)
    large_id, large_expected = seed_board(app, owner, members, cards=500, columns=20)
    small, small_counter = fetch_board(client, auth_header, query_counter, owner, small_id)
    large, large_counter = fetch_board(client, auth_header, query_counter, owner, large_id)
    assert small_counter.count == large_counter.count <= MAX_QUERIES, large_counter.statements
    check_payload(small, small_expected)
    check_payload(large, large_expected)


def test_a_board_without_cards_still_runs_the_same_number_of_statements(app, client, auth_header, query_counter, team):
    owner, members = team
    empty_id, _ = seed_board(app, owner, members, cards=0)
    full_id, _ = seed_board(app, owner, members, cards=20)
    _, empty_counter = fetch_board(client, auth_header, query_counter, owner, empty_id)
    _, full_counter = fetch_board(client, auth_header, query_counter, owner, full_id)
    assert empty_counter.count == full_counter.count <= MAX_QUERIES


# Feature: kano, Property 71: Board detail query count (V16: at most 6, assignees in the payload)
@settings(max_examples=15, deadline=None, suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow])
@given(cards=st.integers(0, 25), per_card=st.integers(0, 5), columns=st.integers(1, 5))
def test_property_board_detail_query_count_is_constant_and_correct(
    app, client, auth_header, query_counter, make_user, reset_database, cards, per_card, columns
):
    reset_database()
    owner, members = make_user(), [make_user() for _ in range(6)]
    board_id, expected = seed_board(app, owner, members, cards=cards, columns=columns, assignees_per_card=per_card)
    data, counter = fetch_board(client, auth_header, query_counter, owner, board_id)
    assert counter.count == MAX_QUERIES, counter.statements
    for card in all_cards(data):
        listed = [a["user_id"] for a in card["assignees"]]
        assert listed == [str(u) for u in expected[uuid.UUID(card["card_id"])]]
