from __future__ import annotations

import sys
import base64
from types import ModuleType
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

import httpx
import pytest

from _stainlex_pkg import Acme, AcmeError, AsyncAcme

VALID_HEADERS = {
    "webhook-id": "msg_1",
    "webhook-timestamp": "1700000000",
    "webhook-signature": "v1,valid",
}
PAYLOAD = '{"type": "card.created", "id": "card_1"}'


class FakeStandardWebhooks(ModuleType):
    """A stand-in for the `standardwebhooks` package, which the offline wheelhouse does not hold."""

    def __init__(self) -> None:
        super().__init__("standardwebhooks")
        self.calls: List[Dict[str, object]] = []
        outer = self

        class Webhook:
            def __init__(self, secret: str) -> None:
                self.secret = secret

            def verify(self, payload: object, headers: Dict[str, str]) -> None:
                outer.calls.append({"secret": self.secret, "payload": payload, "headers": headers})
                if headers["webhook-signature"] != "v1,valid":
                    raise ValueError("bad signature")

        self.Webhook = Webhook


@pytest.fixture
def standardwebhooks(monkeypatch: pytest.MonkeyPatch) -> FakeStandardWebhooks:
    fake = FakeStandardWebhooks()
    monkeypatch.setitem(sys.modules, "standardwebhooks", fake)
    return fake


def make_client(secret: Optional[str] = "whsec_client") -> Acme:
    return Acme(api_key="k", webhook_secret=secret)


def test_unwrap_verifies_with_the_client_secret_and_returns_the_parsed_json(
    standardwebhooks: FakeStandardWebhooks,
) -> None:
    event = make_client().webhooks.unwrap(PAYLOAD, VALID_HEADERS)

    assert event == {"type": "card.created", "id": "card_1"}
    [call] = standardwebhooks.calls
    assert call["secret"] == "whsec_client"
    assert call["payload"] == PAYLOAD
    assert call["headers"] == VALID_HEADERS


def test_an_explicit_secret_wins_over_the_clients(standardwebhooks: FakeStandardWebhooks) -> None:
    make_client().webhooks.verify_signature(PAYLOAD, VALID_HEADERS, secret="whsec_call")

    assert standardwebhooks.calls[0]["secret"] == "whsec_call"


def test_the_secret_is_read_from_its_environment_variable(
    standardwebhooks: FakeStandardWebhooks, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("CONFORMANCE_WEBHOOK_SECRET", "whsec_env")

    make_client(None).webhooks.verify_signature(PAYLOAD, VALID_HEADERS)

    assert standardwebhooks.calls[0]["secret"] == "whsec_env"


def test_with_options_keeps_the_secret(standardwebhooks: FakeStandardWebhooks) -> None:
    make_client().with_options(max_retries=0).webhooks.verify_signature(PAYLOAD, VALID_HEADERS)

    assert standardwebhooks.calls[0]["secret"] == "whsec_client"


def test_no_secret_anywhere_raises_value_error(
    standardwebhooks: FakeStandardWebhooks, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("CONFORMANCE_WEBHOOK_SECRET", raising=False)

    with pytest.raises(ValueError, match="webhook_secret"):
        make_client(None).webhooks.verify_signature(PAYLOAD, VALID_HEADERS)


def test_a_missing_header_raises_value_error(standardwebhooks: FakeStandardWebhooks) -> None:
    with pytest.raises(ValueError):
        make_client().webhooks.verify_signature(PAYLOAD, {"webhook-id": "msg_1"})


def test_a_failed_verification_surfaces_the_librarys_error(
    standardwebhooks: FakeStandardWebhooks,
) -> None:
    headers = {**VALID_HEADERS, "webhook-signature": "v1,forged"}

    with pytest.raises(ValueError, match="bad signature"):
        make_client().webhooks.unwrap(PAYLOAD, headers)


def test_a_missing_package_names_the_extra(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(sys.modules, "standardwebhooks", None)

    with pytest.raises(AcmeError, match=r"\[webhooks\]"):
        make_client().webhooks.verify_signature(PAYLOAD, VALID_HEADERS)


def test_parse_verifies_then_builds_the_event(standardwebhooks: FakeStandardWebhooks) -> None:
    event = make_client().webhooks.parse(PAYLOAD, headers=VALID_HEADERS, secret=b"whsec_bytes")

    assert type(event).__name__ == "CardCreatedEvent"
    assert getattr(event, "id") == "card_1"
    assert standardwebhooks.calls[0]["secret"] == "whsec_bytes"


def test_parse_unsafe_builds_the_event_without_verifying(
    standardwebhooks: FakeStandardWebhooks,
) -> None:
    event = make_client(None).webhooks.parse_unsafe('{"type": "card.updated", "id": "card_2"}')

    assert type(event).__name__ == "CardUpdatedEvent"
    assert standardwebhooks.calls == []


def test_the_async_twin_verifies_with_plain_methods(standardwebhooks: FakeStandardWebhooks) -> None:
    client = AsyncAcme(api_key="k", webhook_secret="whsec_async")

    assert client.webhooks.unwrap(PAYLOAD, VALID_HEADERS) == {"type": "card.created", "id": "card_1"}
    assert standardwebhooks.calls[0]["secret"] == "whsec_async"


def _signed_headers(secret: str, timestamp_offset_seconds: int = 0) -> Dict[str, str]:
    """Headers signed by the real `standardwebhooks` package, which verifies the key's base64 form."""
    standardwebhooks = pytest.importorskip("standardwebhooks")
    moment = datetime.now(tz=timezone.utc) + timedelta(seconds=timestamp_offset_seconds)
    signature = standardwebhooks.Webhook(secret).sign("msg_1", moment, PAYLOAD)
    return {
        "webhook-id": "msg_1",
        "webhook-timestamp": str(int(moment.timestamp())),
        "webhook-signature": signature,
    }


# Real-signature tests: gated on the seeded `standardwebhooks` package (task 404's seed list). They are
# skipped while the offline wheelhouse lacks it, and use real `whsec_` keys once it is seeded.
REAL_SECRET = "whsec_" + base64.b64encode(b"0123456789abcdef0123456789abcdef").decode()


def test_real_signature_a_correctly_signed_payload_is_unwrapped() -> None:
    headers = _signed_headers(REAL_SECRET)

    assert make_client(REAL_SECRET).webhooks.unwrap(PAYLOAD, headers) == {
        "type": "card.created",
        "id": "card_1",
    }


def test_real_signature_a_wrong_key_is_refused() -> None:
    headers = _signed_headers(REAL_SECRET)
    other = "whsec_" + base64.b64encode(b"fedcba9876543210fedcba9876543210").decode()

    with pytest.raises(Exception):
        make_client(other).webhooks.unwrap(PAYLOAD, headers)


def test_real_signature_a_stale_timestamp_is_refused() -> None:
    headers = _signed_headers(REAL_SECRET, timestamp_offset_seconds=-3600)

    with pytest.raises(Exception):
        make_client(REAL_SECRET).webhooks.unwrap(PAYLOAD, headers)


def test_real_signature_bytes_payloads_and_http_headers_verify() -> None:
    headers = httpx.Headers(_signed_headers(REAL_SECRET))

    event = make_client(REAL_SECRET).webhooks.unwrap(PAYLOAD.encode(), headers)

    assert event == {"type": "card.created", "id": "card_1"}
