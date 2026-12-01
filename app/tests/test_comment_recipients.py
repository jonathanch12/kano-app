"""Property test: who receives the `comment` Notification (pure rule and through the endpoint)."""

import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from assignee_helpers import notifications_of, soft_delete_membership
from helpers import assert_envelope

ROLE_CHOICES = ("admin", "manager", "member", "guest", None)  # None = no active membership
NOTIFIABLE = {"admin", "manager", "member"}


@pytest.mark.unit
# Feature: kano, Property 88: Comment Notification recipients
@settings(max_examples=300, deadline=None)
@given(
    people=st.lists(st.uuids(), min_size=1, max_size=8, unique=True),
    data=st.data(),
)
def test_property_pure_rule_equals_the_set_expression(people, data):
    from app.blueprints.notifications.service.notification_service import comment_recipients

    pick = lambda: data.draw(st.lists(st.sampled_from(people), max_size=8))  # noqa: E731
    author = data.draw(st.sampled_from(people))
    admin = data.draw(st.one_of(st.none(), st.sampled_from(people)))
    assignees, commenters = pick(), pick()
    roles = {p: data.draw(st.sampled_from(ROLE_CHOICES)) for p in people}
    active_roles = {p: r for p, r in roles.items() if r is not None}
    result = comment_recipients(author, assignees, admin, commenters, active_roles)
    expected = (set(assignees) | set(commenters) | ({admin} if admin else set())) - {author}
    expected = {u for u in expected if active_roles.get(u) in NOTIFIABLE}
    assert set(result) == expected
    assert len(result) == len(set(result))  # no duplicates
    assert author not in result
    assert all(active_roles.get(u) in NOTIFIABLE for u in result)  # never a guest or a non-member


@pytest.mark.e2e
# Feature: kano, Property 88: Comment Notification recipients
@settings(
    max_examples=30,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
)
@given(
    roles=st.lists(st.sampled_from(("manager", "member", "guest", "removed")), min_size=1, max_size=6),
    data=st.data(),
)
def test_property_endpoint_creates_exactly_one_comment_notification_per_recipient(
    app, client, auth_header, make_user, make_board, make_member, make_column, make_card,
    make_comment, reset_database, roles, data,
):
    reset_database()
    board = make_board()
    column = make_column(board)
    users = []
    for role in roles:
        user = make_user()
        make_member(board, user, "member" if role == "removed" else role)
        if role == "removed":
            soft_delete_membership(app, board.board_id, user.user_id)
        users.append(user)
    everyone = users + [board.owner]
    author = data.draw(st.sampled_from(everyone))
    # the author must be able to write: a guest or a removed member is refused, so skip them
    if author is not board.owner:
        role_of_author = roles[users.index(author)]
        if role_of_author in ("guest", "removed"):
            author = board.owner
    assignees = data.draw(st.lists(st.sampled_from(users), max_size=4, unique=True))
    commenters = data.draw(st.lists(st.sampled_from(everyone), max_size=4, unique=True))
    # assign only writers (the API would refuse others, and a stale row is not the point here)
    writer_assignees = [u for u in assignees if roles[users.index(u)] in ("manager", "member")]
    card = make_card(column, title="Property card", assignees=writer_assignees)
    for commenter in commenters:
        make_comment(card, commenter)

    response = client.post(
        f"/api/cards/{card.card_id}/comments", json={"content": "Hi"}, headers=auth_header(author)
    )
    assert_envelope(response, 201)

    def role_of(user):
        return "admin" if user is board.owner else roles[users.index(user)]

    expected = set(writer_assignees) | set(commenters) | {board.owner}
    expected = {u.user_id for u in expected if u is not author and role_of(u) in NOTIFIABLE}
    got = notifications_of(app, type="comment")
    assert sorted(str(r[0]) for r in got) == sorted(str(u) for u in expected)
    assert all(r[2] == card.card_id for r in got)
    for recipient in expected:
        items = assert_envelope(
            client.get("/api/notifications", headers=auth_header(next(u for u in everyone if u.user_id == recipient))),
            200,
        )["items"]
        assert len(items) == 1
        assert "Property card" in items[0]["message"] and author.name in items[0]["message"]
