"""cards schema package: keeps `from app.blueprints.cards.schema import X` working (G-BE-18).

Importing the model modules here registers all cards models (Card, CardAssignee,
ChecklistItem, CardLink) before `Migrate.init_app`, so `flask db migrate` detects all
10 tables (G-DB-12).
"""
from app.blueprints.cards.schema.assignee_model import CardAssignee
from app.blueprints.cards.schema.card_model import CARD_STATUSES, Card
from app.blueprints.cards.schema.card_schemas import (
    CardAssigneeSchema,
    CardBaseSchema,
    CardCreateSchema,
    CardDetailSchema,
    CardPositionSchema,
    CardQuerySchema,
    CardSchema,
    CardSearchResultSchema,
    CardUpdateSchema,
)
from app.blueprints.cards.schema.checklist_model import ChecklistItem
from app.blueprints.cards.schema.checklist_schemas import (
    ChecklistCreateSchema,
    ChecklistItemSchema,
    ChecklistUpdateSchema,
)
from app.blueprints.cards.schema.link_model import CardLink
from app.blueprints.cards.schema.link_schemas import (
    CardLinkCreateSchema,
    CardLinkSchema,
    CardLinkUpdateSchema,
)
from app.blueprints.cards.schema.url_rules import default_label, validate_link_url

__all__ = [
    "CARD_STATUSES",
    "Card",
    "CardAssignee",
    "CardAssigneeSchema",
    "CardBaseSchema",
    "CardCreateSchema",
    "CardDetailSchema",
    "CardLink",
    "CardLinkCreateSchema",
    "CardLinkSchema",
    "CardLinkUpdateSchema",
    "CardPositionSchema",
    "CardQuerySchema",
    "CardSchema",
    "CardSearchResultSchema",
    "CardUpdateSchema",
    "ChecklistCreateSchema",
    "ChecklistItem",
    "ChecklistItemSchema",
    "ChecklistUpdateSchema",
    "default_label",
    "validate_link_url",
]
