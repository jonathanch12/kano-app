"""Endpoint examples for the V16 Card assignees (create, replace, clear, 400s, guest, shape)."""
import uuid
from types import SimpleNamespace

import pytest

from assignee_helpers import (
    active_user_ids,
    assignee_rows,
    card_snapshot,
    ids,
    soft_delete_membership,
)
from helpers import assert_envelope

pytestmark = pytest.mark.e2e


def create_url(column):
    return f"/api/columns/{column.column_id}/cards"


def card_url(card):
    return f"/api/cards/{card.card_id}"


@pytest.fixture
def world(make_board, make_member, make_column, make_user):
    """A Board with an admin, a manager, two members, a guest, a removed member, and a stranger."""
    board = make_board()
    removed = make_member(board).member  # its membership is soft deleted in the tests that need it
    return SimpleNamespace(
        board=board,
        admin=board.owner,
        manager=make_member(board, role="manager").member,
        a=make_member(board).member,
        b=make_member(board).member,
        guest=make_member(board, role="guest").member,
        removed=removed,
        stranger=make_user(),
        column=make_column(board),
        other_column=make_column(board),
    )


def test_create_with_assignee_ids_returns_assignees_and_no_old_fields(client, world, auth_header, app):
    body = {"title": "Spec", "assignee_ids": ids([world.a, world.b])}
    data = assert_envelope(
        client.post(create_url(world.column), json=body, headers=auth_header(world.admin)), 201
    )
    assert {a["user_id"] for a in data["assignees"]} == {str(world.a.user_id), str(world.b.user_id)}
    assert all(set(a) == {"user_id", "name"} for a in data["assignees"])
    assert "assignee" not in data and "assignee_id" not in data
    assert active_user_ids(app, uuid.UUID(data["card_id"])) == {world.a.user_id, world.b.user_id}


def test_create_without_the_field_or_with_an_empty_list_has_no_assignees(client, world, auth_header):
    for body in ({"title": "One"}, {"title": "Two", "assignee_ids": []}):
        data = assert_envelope(
            client.post(create_url(world.column), json=body, headers=auth_header(world.admin)), 201
        )
        assert data["assignees"] == []


def test_replace_adds_removes_and_keeps_the_kept_row(client, world, auth_header, make_card, app):
    card = make_card(world.column, assignees=[world.a, world.b])
    before = {r["user_id"]: r for r in assignee_rows(app, card.card_id)}
    body = {"assignee_ids": ids([world.b, world.manager])}
    data = assert_envelope(client.patch(card_url(card), json=body, headers=auth_header(world.admin)), 200)
    assert {a["user_id"] for a in data["assignees"]} == {str(world.b.user_id), str(world.manager.user_id)}
    after = {r["user_id"]: r for r in assignee_rows(app, card.card_id)}
    assert set(after) == {world.b.user_id, world.manager.user_id}
    assert after[world.b.user_id]["card_assignee_id"] == before[world.b.user_id]["card_assignee_id"]
    gone = [
        r for r in assignee_rows(app, card.card_id, include_deleted=True) if r["user_id"] == world.a.user_id
    ]
    assert len(gone) == 1 and gone[0]["is_deleted"] and gone[0]["deleted_at"] is not None


def test_empty_list_clears_and_an_absent_field_leaves_the_list(client, world, auth_header, make_card, app):
    card = make_card(world.column, assignees=[world.a, world.b])
    data = assert_envelope(
        client.patch(card_url(card), json={"title": "Renamed"}, headers=auth_header(world.admin)), 200
    )
    assert len(data["assignees"]) == 2
    assert active_user_ids(app, card.card_id) == {world.a.user_id, world.b.user_id}
    data = assert_envelope(
        client.patch(card_url(card), json={"assignee_ids": []}, headers=auth_header(world.admin)), 200
    )
    assert data["assignees"] == [] and active_user_ids(app, card.card_id) == set()


def test_a_user_can_be_assigned_again_after_removal(client, world, auth_header, make_card, app):
    card = make_card(world.column, assignees=[world.a])
    for new in ([], [world.a]):
        body = {"assignee_ids": ids(new)}
        assert_envelope(client.patch(card_url(card), json=body, headers=auth_header(world.admin)), 200)
    assert active_user_ids(app, card.card_id) == {world.a.user_id}
    assert len(assignee_rows(app, card.card_id, include_deleted=True)) == 2


def _bad_bodies(world):
    valid = ids([world.a])
    return [
        ("assignee_ids", {"assignee_ids": [str(uuid.uuid4()) for _ in range(11)]}),
        ("assignee_ids", {"assignee_ids": valid + valid}),
        ("assignee_ids", {"assignee_ids": valid + [valid[0].replace("-", "")]}),
        ("assignee_ids", {"assignee_ids": None}),
        ("assignee_ids", {"assignee_ids": "not a list"}),
        ("assignee_ids", {"assignee_ids": ["not-a-uuid"]}),
        ("assignee_ids", {"assignee_ids": ids([world.guest])}),
        ("assignee_ids", {"assignee_ids": ids([world.removed])}),
        ("assignee_ids", {"assignee_ids": ids([world.stranger])}),
        ("assignee_ids", {"assignee_ids": [str(uuid.uuid4())]}),
        ("assignee_ids", {"assignee_ids": valid + ids([world.guest])}),
        ("assignee_id", {"assignee_id": valid[0]}),
        ("assignee_id", {"assignee_id": valid[0], "assignee_ids": valid}),
        ("assignee_id", {"assignee_id": None}),
    ]


def test_every_bad_update_gives_400_names_the_field_and_changes_nothing(
    client, world, auth_header, make_card, app
):
    soft_delete_membership(app, world.board.board_id, world.removed.user_id)
    card = make_card(world.column, assignees=[world.b], title="Original")
    for field, extra in _bad_bodies(world):
        before = card_snapshot(app, card.card_id)
        body = {"title": "Changed", "status": "DONE", **extra}
        message = assert_envelope(
            client.patch(card_url(card), json=body, headers=auth_header(world.admin)), 400
        )
        assert field in message, (extra, message)
        assert card_snapshot(app, card.card_id) == before, extra


def test_every_bad_create_gives_400_names_the_field_and_creates_nothing(
    client, world, auth_header, count_rows, app
):
    from app.blueprints.cards.schema import Card, CardAssignee

    soft_delete_membership(app, world.board.board_id, world.removed.user_id)
    for field, extra in _bad_bodies(world):
        body = {"title": "New", **extra}
        message = assert_envelope(
            client.post(create_url(world.column), json=body, headers=auth_header(world.admin)), 400
        )
        assert field in message, (extra, message)
    assert count_rows(Card) == 0 and count_rows(CardAssignee) == 0


def test_a_guest_write_gets_403_and_the_assignees_do_not_change(client, world, auth_header, make_card, app):
    card = make_card(world.column, assignees=[world.a])
    before = card_snapshot(app, card.card_id)
    body = {"assignee_ids": ids([world.b])}
    assert_envelope(client.patch(card_url(card), json=body, headers=auth_header(world.guest)), 403)
    assert card_snapshot(app, card.card_id) == before
    assert_envelope(
        client.post(create_url(world.column), json={"title": "x"}, headers=auth_header(world.guest)), 403
    )


def test_every_card_response_carries_assignees_only(client, world, auth_header, make_card):
    card = make_card(world.column, title="T", assignees=[world.a])
    headers = auth_header(world.admin)
    position = {"column_id": str(world.other_column.column_id), "order": 5.0}
    calls = [
        client.get(card_url(card), headers=headers),
        client.patch(card_url(card), json={"title": "T"}, headers=headers),
        client.patch(card_url(card) + "/position", json=position, headers=headers),
        client.get(f"/api/boards/{world.board.board_id}", headers=headers),
        client.get("/api/cards?q=T", headers=headers),
        client.get("/api/cards?assignee=me", headers=auth_header(world.a)),
    ]
    for response in calls:
        assert_envelope(response, 200)
        text = response.get_data(as_text=True)
        assert '"assignee"' not in text and '"assignee_id"' not in text
        assert '"assignees"' in text
    assert assert_envelope(calls[0], 200)["assignees"] == [
        {"user_id": str(world.a.user_id), "name": world.a.name}
    ]
