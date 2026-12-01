"""CardAssignee model: one row per (Card, User) assignment (design A23, D28)."""
import uuid

from app.extensions import db
from app.soft_delete import SoftDeleteMixin


class CardAssignee(SoftDeleteMixin, db.Model):
    __tablename__ = "card_assignees"

    card_assignee_id = db.Column(db.Uuid, primary_key=True, default=uuid.uuid4)
    card_id = db.Column(
        db.Uuid, db.ForeignKey("cards.card_id", name="fk_card_assignees_cards"), nullable=False
    )
    user_id = db.Column(
        db.Uuid, db.ForeignKey("users.user_id", name="fk_card_assignees_users"), nullable=False
    )

    __table_args__ = (
        # A soft deleted row does not block assigning the same User again (Requirement 2.18).
        db.Index(
            "uq_card_assignees_card_user_active",
            "card_id",
            "user_id",
            unique=True,
            postgresql_where=db.text("is_deleted = false"),
        ),
        db.Index("ix_card_assignees_card_id", "card_id"),
        db.Index("ix_card_assignees_user_id", "user_id"),
    )
