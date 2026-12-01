"""Pure and schema-level tests for the `assignee_ids` list rules (no database)."""
import uuid

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st
from marshmallow import ValidationError

from app.blueprints.cards.schema import CardCreateSchema, CardUpdateSchema
from app.blueprints.cards.service.assignee_rules import MAX_ASSIGNEES, validate_assignee_ids

pytestmark = pytest.mark.unit

_uuids = st.uuids()
_writes = st.sampled_from([str, lambda value: value.hex, lambda value: str(value).upper()])
SCHEMAS = (CardCreateSchema(), CardUpdateSchema())


def _spellings(values, data):
    """Write every UUID as hyphenated, plain hex, or uppercase text."""
    return [data.draw(_writes)(value) for value in values]


def _error_text(error):
    return str(error.messages)


# Feature: kano, Property 84: Assignee list validation
@settings(max_examples=200, deadline=None)
@given(values=st.lists(_uuids, max_size=MAX_ASSIGNEES, unique=True), data=st.data())
def test_a_list_of_at_most_ten_distinct_valid_ids_is_accepted(values, data):
    texts = _spellings(values, data)
    assert validate_assignee_ids(texts) == values
    for schema in SCHEMAS:
        assert schema.load({"title": "A card", "assignee_ids": texts})["assignee_ids"] == values


# Feature: kano, Property 84: Assignee list validation
@settings(max_examples=100, deadline=None)
@given(values=st.lists(_uuids, min_size=MAX_ASSIGNEES + 1, max_size=12, unique=True))
def test_more_than_ten_ids_are_rejected_and_the_error_names_the_field(values):
    texts = [str(value) for value in values]
    with pytest.raises(ValidationError) as caught:
        validate_assignee_ids(texts)
    assert "assignee_ids" in str(caught.value)
    for schema in SCHEMAS:
        with pytest.raises(ValidationError) as error:
            schema.load({"title": "A card", "assignee_ids": texts})
        assert "assignee_ids" in error.value.messages


# Feature: kano, Property 84: Assignee list validation
@settings(max_examples=200, deadline=None)
@given(
    values=st.lists(_uuids, min_size=1, max_size=9, unique=True),
    pick=st.data(),
)
def test_a_repeated_id_is_rejected_also_with_and_without_hyphens(values, pick):
    repeated = pick.draw(st.sampled_from(values))
    other_spelling = pick.draw(st.sampled_from([repeated.hex, str(repeated).upper(), str(repeated)]))
    texts = [str(value) for value in values] + [other_spelling]
    with pytest.raises(ValidationError) as caught:
        validate_assignee_ids(texts)
    assert "assignee_ids" in str(caught.value)
    for schema in SCHEMAS:
        with pytest.raises(ValidationError) as error:
            schema.load({"title": "A card", "assignee_ids": texts})
        assert "assignee_ids" in error.value.messages


_not_uuid_items = st.one_of(
    st.integers(),
    st.floats(allow_nan=False),
    st.booleans(),
    st.none(),
    st.dictionaries(st.text(max_size=3), st.integers(), max_size=2),
    st.text(max_size=40).filter(lambda text: not _is_uuid(text)),
)
_not_list_values = st.one_of(
    st.none(),
    st.text(max_size=40),
    st.integers(),
    st.booleans(),
    st.dictionaries(st.text(max_size=3), st.integers(), max_size=2),
)


def _is_uuid(text):
    try:
        uuid.UUID(text)
    except ValueError:
        return False
    return True


# Feature: kano, Property 84: Assignee list validation
@settings(max_examples=200, deadline=None)
@given(
    good=st.lists(_uuids, max_size=5, unique=True),
    bad=_not_uuid_items,
    position=st.integers(min_value=0, max_value=5),
)
def test_an_item_that_is_not_a_valid_uuid_string_is_rejected(good, bad, position):
    texts = [str(value) for value in good]
    texts.insert(min(position, len(texts)), bad)
    with pytest.raises(ValidationError):
        validate_assignee_ids(texts)
    for schema in SCHEMAS:
        with pytest.raises(ValidationError) as error:
            schema.load({"title": "A card", "assignee_ids": texts})
        assert "assignee_ids" in error.value.messages


# Feature: kano, Property 84: Assignee list validation
@settings(max_examples=100, deadline=None)
@given(value=_not_list_values)
def test_a_value_that_is_not_a_list_is_rejected(value):
    with pytest.raises(ValidationError) as caught:
        validate_assignee_ids(value)
    assert "assignee_ids" in str(caught.value)
    for schema in SCHEMAS:
        with pytest.raises(ValidationError) as error:
            schema.load({"title": "A card", "assignee_ids": value})
        assert "assignee_ids" in error.value.messages


def test_the_empty_list_and_the_absent_field_are_accepted():
    assert validate_assignee_ids([]) == []
    for schema in SCHEMAS:
        assert schema.load({"title": "A card", "assignee_ids": []})["assignee_ids"] == []
        assert "assignee_ids" not in schema.load({"title": "A card"})


# Feature: kano, Property 84: Assignee list validation
@settings(max_examples=100, deadline=None)
@given(
    old_value=st.one_of(st.none(), _uuids.map(str), st.text(max_size=10), st.integers()),
    ids=st.one_of(st.none(), st.lists(_uuids.map(str), max_size=10, unique=True)),
)
def test_assignee_id_is_rejected_alone_and_with_a_valid_assignee_ids(old_value, ids):
    body = {"title": "A card", "assignee_id": old_value}
    if ids is not None:
        body["assignee_ids"] = ids
    for schema in SCHEMAS:
        with pytest.raises(ValidationError) as error:
            schema.load(body)
        assert "assignee_id" in error.value.messages
        assert any("assignee_id" in text for text in error.value.messages["assignee_id"])
