"""Property test: member removal, role change, and cascades touch only the right assignee rows."""
from types import SimpleNamespace

import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st
from sqlalchemy import select

from assignee_helpers import assignee_rows, notifications_of
from helpers import assert_envelope

pytestmark = pytest.mark.e2e

DB_SETTINGS = settings(
    max_examples=30,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
)


def membership_deleted_at(app, board_id, user_id):
    from app.blueprints.boards.schema import BoardMembership
    from app.extensions import db

    with app.app_context():
        return db.session.execute(
            select(BoardMembership.deleted_at).where(
                BoardMembership.board_id == board_id, BoardMembership.user_id == user_id
            )
        ).scalar_one()


@pytest.fixture
def world(make_board, make_member, make_column, make_card):
    """Two Boards; the target User is a member of both and assigned on both with another User."""
    board, other_board = make_board(), None
    target = make_member(board).member
    mate = make_member(board).member
    other_board = make_board()
    make_member(other_board, target)
    column, other_column = make_column(board), make_column(other_board)
    return SimpleNamespace(
        board=board, other_board=other_board, admin=board.owner, target=target, mate=mate,
        column=column, other_column=other_column,
        cards=[make_card(column, assignees=[target, mate]) for _ in range(3)],
        other_card=make_card(other_column, assignees=[target]),
    )


def rows_by_card(app, cards):
    return {c.card_id: assignee_rows(app, c.card_id, include_deleted=True) for c in cards}


def test_member_removal_soft_deletes_only_that_users_rows_with_the_change_timestamp(
    client, world, auth_header, app
):
    other_before = rows_by_card(app, [world.other_card])
    response = client.delete(
        f"/api/boards/{world.board.board_id}/members/{world.target.user_id}", headers=auth_header(world.admin)
    )
    assert_envelope(response, 200)
    stamp = membership_deleted_at(app, world.board.board_id, world.target.user_id)
    for card in world.cards:
        rows = {r["user_id"]: r for r in assignee_rows(app, card.card_id, include_deleted=True)}
        assert rows[world.target.user_id]["is_deleted"] and rows[world.target.user_id]["deleted_at"] == stamp
        assert not rows[world.mate.user_id]["is_deleted"]  # the other assignee stays
    assert rows_by_card(app, [world.other_card]) == other_before  # same User, other Board
    assert notifications_of(app) == []


def test_role_change_to_guest_clears_that_user_and_a_later_role_back_allows_assignment(
    client, world, auth_header, app
):
    base = f"/api/boards/{world.board.board_id}/members/{world.target.user_id}"
    assert_envelope(client.patch(base, json={"role": "manager"}, headers=auth_header(world.admin)), 200)
    for card in world.cards:  # a role change to manager keeps the assignments
        assert world.target.user_id in {r["user_id"] for r in assignee_rows(app, card.card_id)}
    assert_envelope(client.patch(base, json={"role": "guest"}, headers=auth_header(world.admin)), 200)
    for card in world.cards:
        active = {r["user_id"] for r in assignee_rows(app, card.card_id)}
        assert active == {world.mate.user_id}
        assert all(r["deleted_at"] is not None for r in assignee_rows(app, card.card_id, True) if r["user_id"] == world.target.user_id)
    assert {r["user_id"] for r in assignee_rows(app, world.other_card.card_id)} == {world.target.user_id}
    assert notifications_of(app) == []
    assert_envelope(client.patch(base, json={"role": "member"}, headers=auth_header(world.admin)), 200)
    body = {"assignee_ids": [str(world.target.user_id), str(world.mate.user_id)]}
    assert_envelope(
        client.patch(f"/api/cards/{world.cards[0].card_id}", json=body, headers=auth_header(world.admin)), 200
    )


# Feature: kano, Property 90: Removal, role change, and cascades touch only the right rows
@DB_SETTINGS
@given(guest=st.booleans(), assigned=st.sets(st.integers(0, 3), min_size=1))
def test_property_removal_and_guest_change_touch_exactly_the_target_rows(
    app, client, auth_header, make_board, make_member, make_column, make_card, reset_database,
    guest, assigned,
):
    reset_database()
    board = make_board()
    target = make_member(board).member
    mate = make_member(board).member
    column = make_column(board)
    cards = [
        make_card(column, assignees=([target] if i in assigned else []) + [mate]) for i in range(4)
    ]
    before = rows_by_card(app, cards)
    url = f"/api/boards/{board.board_id}/members/{target.user_id}"
    if guest:
        response = client.patch(url, json={"role": "guest"}, headers=auth_header(board.owner))
    else:
        response = client.delete(url, headers=auth_header(board.owner))
    assert_envelope(response, 200)
    for index, card in enumerate(cards):
        now = {r["user_id"]: r for r in assignee_rows(app, card.card_id, include_deleted=True)}
        before_rows = {r["user_id"]: r for r in before[card.card_id]}
        assert now[mate.user_id] == before_rows[mate.user_id]  # the other assignee is untouched
        if index in assigned:
            assert now[target.user_id]["is_deleted"] and now[target.user_id]["deleted_at"]
        else:
            assert target.user_id not in now
    assert notifications_of(app) == []


def test_card_column_and_board_deletes_soft_delete_rows_with_the_shared_timestamp(
    client, world, auth_header, app, make_assignee, make_card, make_column, fetch
):
    from app.blueprints.cards.schema import Card

    headers = auth_header(world.admin)
    # an earlier-deleted row keeps its own deleted_at through every cascade
    early = make_assignee(world.cards[0], world.admin, deleted=True)
    early_stamp = [r for r in assignee_rows(app, world.cards[0].card_id, True) if r["card_assignee_id"] == early.card_assignee_id][0]["deleted_at"]

    assert_envelope(client.delete(f"/api/cards/{world.cards[1].card_id}", headers=headers), 200)
    stamp = fetch(Card, world.cards[1].card_id).deleted_at
    assert all(r["is_deleted"] and r["deleted_at"] == stamp for r in assignee_rows(app, world.cards[1].card_id, True))
    assert [r["user_id"] for r in assignee_rows(app, world.cards[0].card_id)] != []  # sibling untouched

    assert_envelope(client.delete(f"/api/columns/{world.column.column_id}", headers=headers), 200)
    for card in (world.cards[0], world.cards[2]):
        stamp = fetch(Card, card.card_id).deleted_at
        for row in assignee_rows(app, card.card_id, True):
            if row["card_assignee_id"] == early.card_assignee_id:
                assert row["deleted_at"] == early_stamp
            else:
                assert row["is_deleted"] and row["deleted_at"] == stamp
    stamp_card1 = fetch(Card, world.cards[1].card_id).deleted_at
    assert all(r["deleted_at"] == stamp_card1 for r in assignee_rows(app, world.cards[1].card_id, True))  # unchanged

    assert assignee_rows(app, world.other_card.card_id)  # another Board is untouched so far
    assert_envelope(client.delete(f"/api/boards/{world.other_board.board_id}", headers=headers), 403)
    other_admin = world.other_board.owner
    assert_envelope(client.delete(f"/api/boards/{world.other_board.board_id}", headers=auth_header(other_admin)), 200)
    stamp = fetch(Card, world.other_card.card_id).deleted_at
    assert all(r["is_deleted"] and r["deleted_at"] == stamp for r in assignee_rows(app, world.other_card.card_id, True))


def test_an_injected_failure_rolls_back_every_row_of_a_board_delete(client, world, auth_header, app, monkeypatch):
    from app.blueprints.boards.schema import Board
    from app.blueprints.boards.service import cascade

    original = cascade.soft_delete_where

    def fail_on_board(session, model, *conditions, deleted_at):
        if model is Board:
            raise RuntimeError("injected failure")
        return original(session, model, *conditions, deleted_at=deleted_at)

    monkeypatch.setattr(cascade, "soft_delete_where", fail_on_board)
    before = rows_by_card(app, world.cards)
    assert_envelope(client.delete(f"/api/boards/{world.board.board_id}", headers=auth_header(world.admin)), 500)
    assert rows_by_card(app, world.cards) == before
    assert all(not r["is_deleted"] for rows in before.values() for r in rows)
