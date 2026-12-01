"""Pure test of `diff_assignees` (no database)."""
import itertools
import random

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.blueprints.cards.service.assignee_rules import diff_assignees

pytestmark = pytest.mark.unit

_ids = st.sets(st.uuids(), max_size=10)


# Feature: kano, Property 87: The assignee diff and the stored order do not depend on the request order
@settings(max_examples=200, deadline=None)
@given(current=_ids, new=_ids)
def test_diff_is_set_algebra_and_the_three_parts_are_disjoint(current, new):
    added, removed, kept = diff_assignees(current, new)
    assert added == new - current
    assert removed == current - new
    assert kept == current & new
    assert not (added & removed) and not (added & kept) and not (removed & kept)
    assert added | kept == new
    assert removed | kept == current


# Feature: kano, Property 87: The assignee diff and the stored order do not depend on the request order
@settings(max_examples=100, deadline=None)
@given(current=st.sets(st.uuids(), max_size=5), new=st.sets(st.uuids(), max_size=5), seed=st.integers())
def test_diff_is_the_same_for_every_permutation_of_both_inputs(current, new, seed):
    expected = diff_assignees(current, new)
    for ordered_new in itertools.islice(itertools.permutations(new), 120):
        assert diff_assignees(current, list(ordered_new)) == expected
    shuffled_current = list(current)
    random.Random(seed).shuffle(shuffled_current)
    assert diff_assignees(shuffled_current, new) == expected
    assert diff_assignees(iter(shuffled_current), iter(new)) == expected
