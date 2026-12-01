"""Pure assignee rules (design A23, D30): no database and no Flask import."""
import uuid

from marshmallow import ValidationError

MAX_ASSIGNEES = 10


def _fail(detail):
    return ValidationError(f"assignee_ids: {detail}", "assignee_ids")


def validate_assignee_ids(value):
    """Return the parsed ids of `assignee_ids` or raise a ValidationError naming `assignee_ids`.

    Rules: a list (not null), at most 10 items, every item a valid UUID (a string or a UUID),
    and no duplicates after parsing, so one id with and without hyphens counts as a duplicate.
    """
    if not isinstance(value, list):
        raise _fail("must be a list of user ids")
    if len(value) > MAX_ASSIGNEES:
        raise _fail(f"at most {MAX_ASSIGNEES} assignees are allowed")
    parsed = []
    for item in value:
        if isinstance(item, uuid.UUID):
            parsed.append(item)
            continue
        if not isinstance(item, str):
            raise _fail("every item must be a valid UUID string")
        try:
            parsed.append(uuid.UUID(item))
        except ValueError:
            raise _fail("every item must be a valid UUID string") from None
    if len(set(parsed)) != len(parsed):
        raise _fail("duplicate user ids are not allowed")
    return parsed


def diff_assignees(current, new):
    """Return `(added, removed, kept)` as frozensets; the order of the inputs is irrelevant."""
    current_set, new_set = frozenset(current), frozenset(new)
    return new_set - current_set, current_set - new_set, current_set & new_set
