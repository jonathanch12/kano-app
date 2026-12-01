"""Card assignees: read side, diff writes, and soft delete helpers (design A23, D28, D30)."""
from sqlalchemy import select, update

from app.blueprints.cards.schema import Card, CardAssignee
from app.blueprints.cards.service.assignee_rules import diff_assignees
from app.blueprints.users.schema import User
from app.extensions import db


def assignees_for_cards(card_ids):
    """`{card_id: [{user_id, name}]}` for the given Cards in one query (an empty list per Card).

    Only non-deleted rows of non-deleted Users, ordered by `created_at` then `user_id`.
    """
    card_ids = list(card_ids)
    out = {card_id: [] for card_id in card_ids}
    rows = db.session.execute(
        select(CardAssignee.card_id, User.user_id, User.name)
        .join(User, User.user_id == CardAssignee.user_id)
        .where(
            CardAssignee.card_id.in_(card_ids),
            CardAssignee.is_deleted.is_(False),
            User.is_deleted.is_(False),
        )
        .order_by(CardAssignee.created_at, CardAssignee.user_id)
    ).all()
    for card_id, user_id, name in rows:
        out[card_id].append({"user_id": str(user_id), "name": name})
    return out


def apply_assignee_change(card, new_ids, now):
    """Make the assignee set of `card` exactly `new_ids`; return `(added, removed, kept)`.

    Removed rows are soft deleted, added rows are inserted (one shared `created_at`, in `str`
    order), and kept rows are untouched. The caller commits.
    """
    current = set(
        db.session.scalars(
            select(CardAssignee.user_id).where(
                CardAssignee.card_id == card.card_id, CardAssignee.is_deleted.is_(False)
            )
        )
    )
    added, removed, kept = diff_assignees(current, new_ids)
    if removed:
        db.session.execute(
            update(CardAssignee)
            .where(
                CardAssignee.card_id == card.card_id,
                CardAssignee.user_id.in_(removed),
                CardAssignee.is_deleted.is_(False),
            )
            .values(is_deleted=True, deleted_at=now, updated_at=now)
            .execution_options(synchronize_session=False)
        )
    for user_id in sorted(added, key=str):
        db.session.add(
            CardAssignee(card_id=card.card_id, user_id=user_id, created_at=now, updated_at=now)
        )
    return added, removed, kept


def remove_user_assignments(board_id, user_id, deleted_at):
    """Soft delete that User's assignments on the Cards of the Board; return the row count."""
    return db.session.execute(
        update(CardAssignee)
        .where(
            CardAssignee.user_id == user_id,
            CardAssignee.is_deleted.is_(False),
            CardAssignee.card_id.in_(select(Card.card_id).where(Card.board_id == board_id)),
        )
        .values(is_deleted=True, deleted_at=deleted_at, updated_at=deleted_at)
        .execution_options(synchronize_session=False)
    ).rowcount


def soft_delete_assignees(card_ids_subquery, deleted_at):
    """Soft delete the non-deleted rows of the Cards in `card_ids_subquery` (cascade step)."""
    return db.session.execute(
        update(CardAssignee)
        .where(CardAssignee.card_id.in_(card_ids_subquery), CardAssignee.is_deleted.is_(False))
        .values(is_deleted=True, deleted_at=deleted_at, updated_at=deleted_at)
        .execution_options(synchronize_session=False)
    ).rowcount
