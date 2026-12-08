from __future__ import annotations

import json
from typing import Dict, List, Union, Optional
from datetime import datetime, timezone
from typing_extensions import Literal, Annotated

import httpx
import pytest
import pydantic
from pydantic import Field

from _stainlex_pkg._utils import PropertyInfo
from _stainlex_pkg._compat import PYDANTIC_V1
from _stainlex_pkg._models import BaseModel, build, validate_type, construct_type
from _stainlex_pkg._exceptions import APIStatusError, APIResponseValidationError
from _stainlex_pkg._base_client import SyncAPIClient


class Owner(BaseModel):
    name: str


class Card(BaseModel):
    id: str
    last_four: Optional[str] = Field(default=None, alias="lastFour")
    owner: Optional[Owner] = None
    tags: List[str] = []
    created_at: Optional[datetime] = None
    limit: Optional[float] = None


class Cat(BaseModel):
    kind: Literal["cat"]
    lives: int


class Dog(BaseModel):
    kind: Literal["dog"]
    good: bool


Pet = Annotated[Union[Cat, Dog], PropertyInfo(discriminator="kind")]


class Household(BaseModel):
    pets: List[Pet]
    by_name: Dict[str, Owner] = {}


def test_unknown_fields_are_kept() -> None:
    card = Card.construct(id="card_1", colour="blue", nested={"a": 1})

    assert card.id == "card_1"
    assert getattr(card, "colour") == "blue"
    assert getattr(card, "nested") == {"a": 1}
    assert card.to_dict() == {"id": "card_1", "colour": "blue", "nested": {"a": 1}}


def test_unknown_fields_are_kept_when_validated() -> None:
    card = validate_type(type_=Card, value={"id": "card_1", "colour": "blue"})

    assert getattr(card, "colour") == "blue"
    assert json.loads(card.to_json()) == {"id": "card_1", "colour": "blue"}


def test_nested_values_are_built_without_validation() -> None:
    card = Card.construct(
        id="card_1",
        lastFour="4242",
        owner={"name": "Ada"},
        created_at="2024-03-22T18:11:19Z",
        limit=10,
    )

    assert card.last_four == "4242"
    assert isinstance(card.owner, Owner)
    assert card.owner.name == "Ada"
    assert card.created_at == datetime(2024, 3, 22, 18, 11, 19, tzinfo=timezone.utc)
    assert card.limit == 10.0 and isinstance(card.limit, float)


def test_a_value_that_does_not_fit_is_kept_as_it_came() -> None:
    card = Card.construct(id=123, owner="not an owner", created_at="not a date")

    assert card.id == 123
    assert card.owner == "not an owner"
    assert card.created_at == "not a date"


def test_a_none_value_takes_the_field_default() -> None:
    card = Card.construct(id="card_1", tags=None)

    assert card.tags == []


def test_a_discriminated_union_picks_the_variant_its_tag_names() -> None:
    household = Household.construct(
        pets=[{"kind": "dog", "good": "very"}, {"kind": "cat", "lives": 9}],
        by_name={"ada": {"name": "Ada"}},
    )

    assert isinstance(household.pets[0], Dog)
    assert isinstance(household.pets[1], Cat)
    assert isinstance(household.by_name["ada"], Owner)


def test_to_dict_keys_by_api_name_and_drops_unset_fields() -> None:
    card = Card.construct(id="card_1", lastFour="4242")

    assert card.to_dict() == {"id": "card_1", "lastFour": "4242"}
    assert card.to_dict(use_api_names=False)["last_four"] == "4242"
    assert card.to_dict(exclude_unset=False)["tags"] == []


def test_to_dict_in_json_mode_writes_dates_as_text() -> None:
    card = Card.construct(id="card_1", created_at="2024-03-22T18:11:19Z")

    assert card.to_dict(mode="json")["created_at"].startswith("2024-03-22T18:11:19")


def test_str_names_the_model_and_its_fields() -> None:
    assert str(Owner.construct(name="Ada")) == "Owner(name='Ada')"


def test_build_refuses_positional_arguments() -> None:
    with pytest.raises(TypeError, match="Received positional arguments which are not supported"):
        build(Owner, "Ada")  # type: ignore[call-arg]

    assert build(Owner, name="Ada").name == "Ada"


def test_construct_type_builds_lists_and_dicts_of_models() -> None:
    owners = construct_type(type_=List[Owner], value=[{"name": "Ada"}, {"name": "Grace"}])
    by_name = construct_type(type_=Dict[str, Owner], value={"ada": {"name": "Ada"}})

    assert [owner.name for owner in owners] == ["Ada", "Grace"]  # type: ignore[union-attr]
    assert isinstance(by_name["ada"], Owner)  # type: ignore[index]


def test_validate_type_raises_where_construct_does_not() -> None:
    with pytest.raises(pydantic.ValidationError):
        validate_type(type_=Owner, value={"name": {"not": "a name"}})


@pytest.mark.skipif(not PYDANTIC_V1, reason="v1 only")
def test_v1_refuses_dump_arguments_only_v2_understands() -> None:
    owner = Owner.construct(name="Ada")

    with pytest.raises(ValueError, match="round_trip is only supported in Pydantic v2"):
        owner.model_dump(round_trip=True)
    with pytest.raises(ValueError, match="mode must be either 'json' or 'python'"):
        owner.model_dump(mode="yaml")
    with pytest.raises(ValueError, match="ensure_ascii is only supported in Pydantic v2"):
        owner.model_dump_json(ensure_ascii=True)


class _Client(SyncAPIClient):
    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:
        return APIStatusError(err_msg, response=response, body=body)


def _client(handler: httpx.MockTransport, *, strict: bool) -> _Client:
    return _Client(
        version="1",
        base_url="http://localhost:4010",
        http_client=httpx.Client(transport=handler),
        _strict_response_validation=strict,
    )


def test_a_response_is_built_as_the_model_with_its_unknown_fields() -> None:
    transport = httpx.MockTransport(lambda _: httpx.Response(200, json={"id": "card_1", "owner": {"name": "Ada"}, "x": 1}))

    card = _client(transport, strict=False).get("/cards/card_1", cast_to=Card)

    assert isinstance(card, Card)
    assert isinstance(card.owner, Owner)
    assert getattr(card, "x") == 1


def test_strict_validation_raises_the_response_validation_error() -> None:
    transport = httpx.MockTransport(lambda _: httpx.Response(200, json={"owner": {"name": "Ada"}}))

    with pytest.raises(APIResponseValidationError, match="Data returned by API invalid for expected schema."):
        _client(transport, strict=True).get("/cards/card_1", cast_to=Card)


def test_strict_validation_refuses_a_body_that_is_not_json() -> None:
    transport = httpx.MockTransport(lambda _: httpx.Response(200, text="hello", headers={"content-type": "text/plain"}))

    with pytest.raises(APIResponseValidationError, match="Expected Content-Type response header"):
        _client(transport, strict=True).get("/hello", cast_to=Card)
    assert _client(transport, strict=False).get("/hello", cast_to=Card) == "hello"
