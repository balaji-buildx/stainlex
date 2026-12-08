from __future__ import annotations

from typing import List

import httpx

from _stainlex_pkg import Acme


def test_a_multipart_list_is_one_part_per_item_under_the_repeat_array_format() -> None:
    requests: List[httpx.Request] = []

    def reply(request: httpx.Request) -> httpx.Response:
        request.read()
        requests.append(request)
        return httpx.Response(200, json={"id": "file_1"})

    client = Acme(api_key="k", http_client=httpx.Client(transport=httpx.MockTransport(reply)))

    client.files.upload(file=("a.txt", b"x", "text/plain"), tags=["a", "b"], meta={"k": "v"})

    [request] = requests
    assert request.content.count(b'name="tags"') == 2
    assert b'name="tags[]"' not in request.content
    assert b'name="meta[k]"' in request.content


def test_a_list_of_files_is_one_part_per_file_under_the_repeat_array_format() -> None:
    from _stainlex_pkg._utils import extract_files

    files = extract_files({"file": [b"a", b"b"]}, paths=[["file", "<array>"]], array_format="repeat")

    assert files == [("file", b"a"), ("file", b"b")]
