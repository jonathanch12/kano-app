"""Card create, update, and delete."""
from sqlalchemy import func, select

from app.blueprints.cards.schema import Card, CardDetailSchema, CardLink, CardSchema, ChecklistItem
from app.blueprints.comments.schema import Comment
from app.blueprints.cards.service.assignees import (
    apply_assignee_change,
    assignees_for_cards,
    soft_delete_assignees,
)
from app.blueprints.cards.service.counts import NO_COUNTS, apply_counts, counts_for_card
from app.blueprints.cards.service.status import apply_status_change
from app.blueprints.notifications import service as notifications
from app.extensions import db
from app.ordering import next_last_order
from app.permissions import (
    assert_assignees_are_writers,
    get_card_for_reader,
    get_card_for_writer,
    get_column_for_writer,
)
from app.soft_delete import active, soft_delete_where, utcnow

card_schema = CardSchema()
detail_schema = CardDetailSchema()
UPDATABLE_FIELDS = ("title", "description", "due_date", "labels")


def dump_card(card_id, counts=None):
    """Reload the Card (relationships are `lazy="raise"`), attach its assignees, and dump it.

    `counts` is `(checklist_done, checklist_total, link_count)`; one query computes it when None.
    The assignees come from one query (`assignees_for_cards`), never from the relationship.
    """
    card = db.session.execute(
        select(Card).where(Card.card_id == card_id).execution_options(populate_existing=True)
    ).scalar_one()
    apply_counts(card, counts if counts is not None else counts_for_card(card_id))
    card.assignee_list = assignees_for_cards([card_id])[card_id]
    return card_schema.dump(card)


def get_card_detail(user, card_id):
    """The Card with its checklist, links, and assignees: the Card plus three queries (A18, A23)."""
    get_card_for_reader(card_id, user.user_id)  # 404, then 403 for a non-participant
    card = db.session.execute(select(Card).where(Card.card_id == card_id)).scalar_one()
    items = db.session.execute(
        select(ChecklistItem)
        .where(ChecklistItem.card_id == card_id, active(ChecklistItem))
        .order_by(ChecklistItem.order, ChecklistItem.created_at)
    ).scalars().all()
    links = db.session.execute(
        select(CardLink)
        .where(CardLink.card_id == card_id, active(CardLink))
        .order_by(CardLink.created_at, CardLink.card_link_id)
    ).scalars().all()
    card.checklist, card.links = items, links
    card.assignee_list = assignees_for_cards([card_id])[card_id]
    apply_counts(card, (sum(1 for item in items if item.is_done), len(items), len(links)))
    return detail_schema.dump(card)


def _notify_assignments(card, added, current_user):
    """One `assignment` Notification per newly added User except the actor (design A24)."""
    message = notifications.assignment_message(card.title)
    for recipient_id in notifications.assignment_recipients(added, current_user.user_id):
        notifications.create_notification(recipient_id, notifications.ASSIGNMENT, card, message)


def create_card(user, column_id, load_data):
    column, board, _membership = get_column_for_writer(column_id, user.user_id)
    data = load_data()
    assignee_ids = data.get("assignee_ids", [])
    assert_assignees_are_writers(board.board_id, assignee_ids)  # 400 before any write
    current_max = db.session.execute(
        select(func.max(Card.order)).where(Card.column_id == column_id, active(Card))
    ).scalar_one()
    card = Card(
        board_id=board.board_id,
        column_id=column_id,
        order=next_last_order(current_max),
        **{key: data[key] for key in UPDATABLE_FIELDS if key in data},
    )
    db.session.add(card)
    db.session.flush()
    added, _removed, _kept = apply_assignee_change(card, assignee_ids, utcnow())
    _notify_assignments(card, added, user)
    db.session.commit()
    return dump_card(card.card_id, NO_COUNTS)  # a new Card has no items or links


def update_card(user, card_id, load_data):
    """Change only the supplied fields; notify newly added assignees in the same transaction."""
    card, board, _membership = get_card_for_writer(card_id, user.user_id)
    data = load_data()
    assignee_ids = data.get("assignee_ids")
    if assignee_ids is not None:
        # FOR UPDATE serializes two concurrent assignee changes of the same Card (design A23).
        card, board, _membership = get_card_for_writer(card_id, user.user_id, lock=True)
        assert_assignees_are_writers(board.board_id, assignee_ids)  # 400 before any write
    for key in UPDATABLE_FIELDS:
        if key in data:
            setattr(card, key, data[key])
    # One call, same transaction and same UPDATE as the other fields (design A13).
    now = utcnow()
    card.status, card.completed_at = apply_status_change(
        card.status, card.completed_at, data.get("status"), now
    )
    if assignee_ids is not None:
        added, _removed, _kept = apply_assignee_change(card, assignee_ids, now)
        _notify_assignments(card, added, user)
    db.session.commit()
    return dump_card(card_id)


def delete_card(user, card_id):
    """Soft delete the Card and its Comments, checklist items, and links with one `deleted_at`."""
    get_card_for_writer(card_id, user.user_id)
    ts = utcnow()
    soft_delete_where(db.session, Comment, Comment.card_id == card_id, deleted_at=ts)
    soft_delete_where(
        db.session, ChecklistItem, ChecklistItem.card_id == card_id, deleted_at=ts
    )
    soft_delete_where(db.session, CardLink, CardLink.card_id == card_id, deleted_at=ts)
    soft_delete_assignees(select(Card.card_id).where(Card.card_id == card_id), ts)
    soft_delete_where(db.session, Card, Card.card_id == card_id, deleted_at=ts)
    db.session.commit()
    return {"card_id": str(card_id)}
