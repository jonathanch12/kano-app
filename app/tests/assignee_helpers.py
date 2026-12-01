"""Helpers shared by the V16 assignee tests (database rows, snapshots, request shortcuts)."""
from sqlalchemy import select


def assignee_rows(app, card_id, include_deleted=False):
    """The `card_assignees` rows of a Card, oldest first (detached plain dicts)."""
    from app.blueprints.cards.schema import CardAssignee
    from app.extensions import db

    with app.app_context():
        statement = select(CardAssignee).where(CardAssignee.card_id == card_id)
        if not include_deleted:
            statement = statement.where(CardAssignee.is_deleted.is_(False))
        rows = db.session.execute(
            statement.order_by(CardAssignee.created_at, CardAssignee.user_id)
        ).scalars().all()
        return [
            {
                "card_assignee_id": row.card_assignee_id,
                "user_id": row.user_id,
                "created_at": row.created_at,
                "is_deleted": row.is_deleted,
                "deleted_at": row.deleted_at,
            }
            for row in rows
        ]


def active_user_ids(app, card_id):
    return {row["user_id"] for row in assignee_rows(app, card_id)}


def notifications_of(app, recipient_id=None, type=None):
    """`(recipient_id, type, card_id)` of every non-deleted Notification (optionally filtered)."""
    from app.blueprints.notifications.schema import Notification
    from app.extensions import db

    with app.app_context():
        statement = select(Notification.recipient_id, Notification.type, Notification.card_id).where(
            Notification.is_deleted.is_(False)
        )
        if recipient_id is not None:
            statement = statement.where(Notification.recipient_id == recipient_id)
        if type is not None:
            statement = statement.where(Notification.type == type)
        return [tuple(row) for row in db.session.execute(statement).all()]


def card_snapshot(app, card_id):
    """Every column of the Card row plus its assignee rows, to prove a request changed nothing."""
    from app.blueprints.cards.schema import Card
    from app.extensions import db

    with app.app_context():
        card = db.session.get(Card, card_id)
        columns = {c.name: getattr(card, c.name) for c in Card.__table__.columns}
    return columns, assignee_rows(app, card_id, include_deleted=True)


def soft_delete_membership(app, board_id, user_id):
    """Soft delete one membership directly (a removed member)."""
    from app.blueprints.boards.schema import BoardMembership
    from app.extensions import db

    with app.app_context():
        membership = db.session.execute(
            select(BoardMembership).where(
                BoardMembership.board_id == board_id, BoardMembership.user_id == user_id
            )
        ).scalar_one()
        membership.is_deleted = True
        db.session.commit()


def ids(users):
    return [str(user.user_id) for user in users]


def seed_board(app, owner, members, cards, columns=5, assignees_per_card=3, deleted_rows_per_card=1):
    """Bulk insert one Board with `cards` Cards, checklist items, links, and assignee rows.

    Every Card gets `assignees_per_card` active rows (cycling through `members`), a soft deleted
    row for the next member, 2 checklist items, and 1 link. Returns `(board_id, {card_id: [user_id]})`
    in the expected assignee order (creation order, then user id).
    """
    from app.blueprints.boards.schema import Board, BoardMembership
    from app.blueprints.cards.schema import Card, CardAssignee, CardLink, ChecklistItem
    from app.blueprints.columns.schema import Column
    from app.extensions import db
    from app.soft_delete import utcnow

    with app.app_context():
        board = Board(name="Budget board", created_by=owner.user_id)
        db.session.add(board)
        db.session.flush()
        db.session.add(BoardMembership(board_id=board.board_id, user_id=owner.user_id, role="admin"))
        for member in members:
            db.session.add(BoardMembership(board_id=board.board_id, user_id=member.user_id, role="member"))
        column_objects = []
        for c in range(columns):
            column = Column(board_id=board.board_id, name=f"Column {c}", order=float(c + 1))
            db.session.add(column)
            column_objects.append(column)
        db.session.flush()
        created = utcnow()
        expected = {}
        for n in range(cards):
            card = Card(
                board_id=board.board_id, column_id=column_objects[n % columns].column_id,
                title=f"Card {n}", order=float(n + 1),
            )
            db.session.add(card)
            db.session.flush()
            chosen = [members[(n + k) % len(members)] for k in range(assignees_per_card)]
            for user in chosen:
                db.session.add(
                    CardAssignee(card_id=card.card_id, user_id=user.user_id, created_at=created, updated_at=created)
                )
            if deleted_rows_per_card:
                extra = members[(n + assignees_per_card) % len(members)]
                if extra not in chosen:
                    db.session.add(
                        CardAssignee(
                            card_id=card.card_id, user_id=extra.user_id, is_deleted=True, deleted_at=created
                        )
                    )
            for k in range(2):
                db.session.add(ChecklistItem(card_id=card.card_id, text=f"Item {k}", order=float(k + 1)))
            db.session.add(CardLink(card_id=card.card_id, created_by=owner.user_id, url="https://example.com", label="Link"))
            expected[card.card_id] = sorted((u.user_id for u in chosen), key=str)
        db.session.commit()
        return board.board_id, expected


def assignee_of(app, card_id):
    """The only active assignee of a Card, or None; for tests that use one assignee at a time."""
    found = sorted(active_user_ids(app, card_id), key=str)
    assert len(found) <= 1, found
    return found[0] if found else None
