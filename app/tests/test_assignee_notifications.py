"""Examples for the V16 assignment and comment Notifications and the Notification payload."""
from types import SimpleNamespace

import pytest

from assignee_helpers import ids, notifications_of, soft_delete_membership
from helpers import assert_envelope

pytestmark = pytest.mark.e2e


@pytest.fixture
def world(make_board, make_member, make_column, make_card):
    board = make_board()
    w = SimpleNamespace(
        board=board,
        admin=board.owner,
        manager=make_member(board, role="manager").member,
        a=make_member(board).member,
        b=make_member(board).member,
        c=make_member(board).member,
        guest=make_member(board, role="guest").member,
    )
    w.column = make_column(board)
    w.card = make_card(w.column, title="Spec")
    return w


def patch_assignees(client, auth_header, world, actor, users, card=None):
    card = card or world.card
    return client.patch(
        f"/api/cards/{card.card_id}", json={"assignee_ids": ids(users)}, headers=auth_header(actor)
    )


def comment(client, auth_header, world, author, card=None):
    card = card or world.card
    return client.post(
        f"/api/cards/{card.card_id}/comments", json={"content": "Hello"}, headers=auth_header(author)
    )


def recipients(app, type):
    return sorted(str(r[0]) for r in notifications_of(app, type=type))


def test_create_notifies_each_assignee_except_the_actor(client, world, auth_header, app):
    body = {"title": "New", "assignee_ids": ids([world.a, world.admin, world.b])}
    assert_envelope(
        client.post(f"/api/columns/{world.column.column_id}/cards", json=body, headers=auth_header(world.admin)),
        201,
    )
    assert recipients(app, "assignment") == sorted(ids([world.a, world.b]))


def test_update_notifies_only_newly_added_users_never_the_actor(client, world, auth_header, app):
    assert_envelope(patch_assignees(client, auth_header, world, world.admin, [world.a]), 200)
    assert recipients(app, "assignment") == ids([world.a])
    # a is kept (no new Notification), b is added, the actor adds themselves (none for the actor)
    assert_envelope(patch_assignees(client, auth_header, world, world.manager, [world.a, world.b, world.manager]), 200)
    assert recipients(app, "assignment") == sorted(ids([world.a, world.b]))


def test_removal_by_list_and_a_reordered_same_set_create_no_notification(client, world, auth_header, make_card, app):
    card = make_card(world.column, assignees=[world.a, world.b])
    assert_envelope(patch_assignees(client, auth_header, world, world.admin, [world.b, world.a], card), 200)
    assert_envelope(patch_assignees(client, auth_header, world, world.admin, [world.a], card), 200)
    assert_envelope(patch_assignees(client, auth_header, world, world.admin, [], card), 200)
    assert_envelope(
        client.patch(f"/api/cards/{card.card_id}", json={"title": "Other"}, headers=auth_header(world.admin)), 200
    )
    assert notifications_of(app) == []


def test_member_removal_and_role_change_create_no_notification(client, world, auth_header, make_card, app):
    make_card(world.column, assignees=[world.a, world.b])
    base = f"/api/boards/{world.board.board_id}/members"
    assert_envelope(
        client.patch(f"{base}/{world.a.user_id}", json={"role": "guest"}, headers=auth_header(world.admin)), 200
    )
    assert_envelope(client.delete(f"{base}/{world.b.user_id}", headers=auth_header(world.admin)), 200)
    assert notifications_of(app) == []


def test_comment_goes_to_assignees_admin_and_earlier_commenters_once_each(
    client, world, auth_header, make_card, make_comment, app
):
    card = make_card(world.column, title="Spec", assignees=[world.a, world.admin])  # admin is also an assignee
    make_comment(card, world.b)  # an earlier commenter
    assert_envelope(comment(client, auth_header, world, world.manager, card), 201)
    got = notifications_of(app, type="comment")
    assert sorted(str(r[0]) for r in got) == sorted(ids([world.a, world.admin, world.b]))
    assert len(got) == len({r[0] for r in got})  # one per User with several relations
    assert all(r[2] == card.card_id for r in got)


def test_comment_never_reaches_the_author_a_guest_or_a_removed_member(
    client, world, auth_header, make_card, make_comment, app
):
    card = make_card(world.column, assignees=[world.a])
    make_comment(card, world.guest)  # a guest who commented earlier (a role change since)
    make_comment(card, world.c)
    soft_delete_membership(app, world.board.board_id, world.c.user_id)  # left the Board
    assert_envelope(comment(client, auth_header, world, world.a, card), 201)  # the author is an assignee
    assert recipients(app, "comment") == [str(world.admin.user_id)]


def test_commenter_whose_only_comment_is_soft_deleted_gets_nothing(
    client, world, auth_header, make_card, persist, make_comment, app
):
    card = make_card(world.column)
    old = make_comment(card, world.b)
    assert_envelope(client.delete(f"/api/comments/{old.comment_id}", headers=auth_header(world.b)), 200)
    assert_envelope(comment(client, auth_header, world, world.a, card), 201)
    assert recipients(app, "comment") == [str(world.admin.user_id)]


def test_notification_items_carry_card_id_and_board_id_also_after_the_card_is_deleted(
    client, world, auth_header, app
):
    assert_envelope(patch_assignees(client, auth_header, world, world.admin, [world.a]), 200)
    assert_envelope(client.delete(f"/api/cards/{world.card.card_id}", headers=auth_header(world.admin)), 200)
    page = assert_envelope(client.get("/api/notifications", headers=auth_header(world.a)), 200)
    assert len(page["items"]) == 1
    item = page["items"][0]
    assert item["card_id"] == str(world.card.card_id) and item["board_id"] == str(world.board.board_id)
    assert item["type"] == "assignment"
