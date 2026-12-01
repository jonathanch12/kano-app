"""My Tasks, analytics member activity, and overdue with several assignees (V16)."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from helpers import assert_envelope

pytestmark = pytest.mark.e2e

DB_SETTINGS = settings(
    max_examples=40,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
)
WRITERS = {"admin", "manager", "member"}


def days_ago(days):
    return (datetime.now(timezone.utc) - timedelta(days=days)).date()


@pytest.fixture
def world(make_board, make_member, make_column):
    board = make_board()
    users = {
        "admin": board.owner,
        "manager": make_member(board, role="manager").member,
        "member": make_member(board).member,
        "second": make_member(board).member,
        "guest": make_member(board, role="guest").member,
    }
    roles = {"admin": "admin", "manager": "manager", "member": "member", "second": "member", "guest": "guest"}
    return SimpleNamespace(board=board, users=users, roles=roles, column=make_column(board))


def my_tasks(client, auth_header, user):
    return assert_envelope(client.get("/api/cards?assignee=me", headers=auth_header(user)), 200)


def activity(client, auth_header, world):
    data = assert_envelope(
        client.get(f"/api/boards/{world.board.board_id}/analytics", headers=auth_header(world.users["admin"])), 200
    )
    return {m["user_id"]: m["assigned_cards"] for m in data["member_activity"]}


def overdue(client, auth_header, user):
    return assert_envelope(client.get("/api/notifications/overdue", headers=auth_header(user)), 200)


def test_a_card_with_two_assignees_is_returned_once_to_each_with_the_full_list(
    client, world, auth_header, make_card
):
    a, b = world.users["member"], world.users["second"]
    card = make_card(world.column, assignees=[a, b], due_date=days_ago(3))
    full = sorted([str(a.user_id), str(b.user_id)])
    for user in (a, b):
        items = my_tasks(client, auth_header, user)
        assert [i["card_id"] for i in items] == [str(card.card_id)]
        assert sorted(x["user_id"] for x in items[0]["assignees"]) == full
        assert [i["card_id"] for i in overdue(client, auth_header, user)["items"]] == [str(card.card_id)]
    counts = activity(client, auth_header, world)
    assert counts[str(a.user_id)] == 1 and counts[str(b.user_id)] == 1
    assert my_tasks(client, auth_header, world.users["manager"]) == []


def test_analytics_can_sum_to_more_than_the_number_of_cards(client, world, auth_header, make_card):
    a, b = world.users["member"], world.users["second"]
    make_card(world.column, assignees=[a, b])
    make_card(world.column, assignees=[a, b])
    counts = activity(client, auth_header, world)
    assert sum(counts.values()) == 4  # two cards, each counted once for each assignee


def test_an_unassigned_card_is_overdue_only_for_admin_and_manager(client, world, auth_header, make_card):
    card = make_card(world.column, due_date=days_ago(2))
    for name in ("admin", "manager"):
        assert [i["card_id"] for i in overdue(client, auth_header, world.users[name])["items"]] == [str(card.card_id)]
    for name in ("member", "second", "guest"):
        assert overdue(client, auth_header, world.users[name])["items"] == []


def test_a_card_whose_assignee_rows_are_all_deleted_counts_as_unassigned(
    client, world, auth_header, make_card, make_assignee
):
    card = make_card(world.column, due_date=days_ago(2))
    make_assignee(card, world.users["member"], deleted=True)
    assert overdue(client, auth_header, world.users["member"])["items"] == []
    assert overdue(client, auth_header, world.users["manager"])["total"] == 1


# Feature: kano, Property 91: My Tasks, analytics, and overdue equal a naive model with several assignees
@DB_SETTINGS
@given(
    cards=st.lists(
        st.fixed_dictionaries(
            {
                "assigned": st.sets(st.sampled_from(["admin", "manager", "member", "second", "guest"])),
                "removed": st.sets(st.sampled_from(["admin", "manager", "member", "second", "guest"])),
                "card_deleted": st.booleans(),
                "status": st.sampled_from(["NOT_STARTED", "URGENT", "DONE"]),
                "due": st.sampled_from([None, 0, 3]),  # days ago
            }
        ),
        max_size=6,
    )
)
def test_property_three_views_equal_a_naive_model(
    app, client, auth_header, make_board, make_member, make_column, make_card, make_assignee,
    reset_database, cards,
):
    reset_database()
    board = make_board()
    users = {
        "admin": board.owner,
        "manager": make_member(board, role="manager").member,
        "member": make_member(board).member,
        "second": make_member(board).member,
        "guest": make_member(board, role="guest").member,
    }
    roles = {"admin": "admin", "manager": "manager", "member": "member", "second": "member", "guest": "guest"}
    column = make_column(board)
    model = []
    for spec in cards:
        fields = {"status": spec["status"], "is_deleted": spec["card_deleted"]}
        if spec["due"] is not None:
            fields["due_date"] = days_ago(spec["due"])
        card = make_card(column, assignees=[users[n] for n in sorted(spec["assigned"])], **fields)
        for name in sorted(spec["removed"] - spec["assigned"]):
            make_assignee(card, users[name], deleted=True)
        model.append((card, spec))
    live = [(c, s) for c, s in model if not s["card_deleted"]]

    for name, user in users.items():
        expected = {str(c.card_id): s["assigned"] for c, s in live if name in s["assigned"]}
        items = my_tasks(client, auth_header, user)
        assert sorted(i["card_id"] for i in items) == sorted(expected)  # once each, no duplicates
        for item in items:
            names = {users[n].user_id for n in expected[item["card_id"]]}
            assert {x["user_id"] for x in item["assignees"]} == {str(u) for u in names}
        due = {
            str(c.card_id)
            for c, s in live
            if s["due"] is not None and s["due"] > 0 and s["status"] != "DONE"
            and (
                (name in s["assigned"] and roles[name] in WRITERS)
                or (not s["assigned"] and roles[name] in ("admin", "manager"))
            )
        }
        result = overdue(client, auth_header, user)
        assert {i["card_id"] for i in result["items"]} == due and result["total"] == len(due)

    counts = activity(client, auth_header, world=SimpleNamespace(board=board, users=users))
    for name, user in users.items():
        if roles[name] in WRITERS:
            assert counts[str(user.user_id)] == sum(1 for _, s in live if name in s["assigned"])
        else:
            assert str(user.user_id) not in counts
