from pathlib import Path
import asyncio
import json

import pytest

from twitter_archive_retriever_mcp.archive import (
    ArchiveStore,
    _get_cdx_rows,
    extract_capture,
    normalize_handle,
    parse_cdx_json,
)


def test_normalize_handle_accepts_username_at_and_urls():
    assert normalize_handle("a7ubmama") == "a7ubmama"
    assert normalize_handle("@a7ubmama") == "a7ubmama"
    assert normalize_handle("https://x.com/a7ubmama") == "a7ubmama"
    assert normalize_handle("https://twitter.com/a7ubmama/") == "a7ubmama"


@pytest.mark.parametrize("value", ["", "https://example.com/user", "https://x.com/a/b", "@bad-name", "home"])
def test_normalize_handle_rejects_invalid_input(value):
    with pytest.raises(ValueError):
        normalize_handle(value)


def test_parse_cdx_json():
    payload = [
        ["timestamp", "original", "statuscode"],
        ["20200102030405", "https://twitter.com/test/status/123", "200"],
    ]
    assert parse_cdx_json(payload) == [
        {"timestamp": "20200102030405", "original": "https://twitter.com/test/status/123", "statuscode": "200"}
    ]
    assert parse_cdx_json([]) == []


def test_cdx_query_includes_json_captures_without_status_code():
    class Response:
        status_code = 200
        headers = {}

        def raise_for_status(self):
            pass

        def json(self):
            return [
                ["timestamp", "original", "statuscode", "mimetype", "digest"],
                ["20260205102727", "https://twitter.com/pearlinredsea/status/123", "-", "application/json", "digest"],
            ]

    class Client:
        params = None

        async def get(self, url, params):
            self.params = params
            return Response()

    client = Client()
    rows = asyncio.run(_get_cdx_rows(client, "pearlinredsea", "twitter.com"))
    assert rows[0]["statuscode"] == "-"
    assert client.params["url"] == "https://twitter.com/pearlinredsea/status/*"
    assert "filter" not in client.params


def test_extract_capture_reads_post_text_and_media():
    html = '''
    <html><head>
      <meta property="og:description" content="A public archived post" />
      <meta property="og:image" content="https://pbs.twimg.com/media/abc.jpg" />
      <meta property="og:video" content="https://video.twimg.com/ext_tw_video/clip.mp4" />
    </head></html>
    '''
    result = extract_capture("https://twitter.com/test/status/123", "20200102030405", html)
    assert result["post_id"] == "123"
    assert result["text"] == "A public archived post"
    assert result["text_available"] is True
    assert {item["kind"] for item in result["media"]} == {"photo", "video"}
    assert result["wayback_url"].startswith("https://web.archive.org/web/20200102030405/")


def test_extract_capture_reads_twitter_json_and_native_media():
    payload = {
        "data": {
            "id": "123",
            "author_id": "user-1",
            "created_at": "2026-02-05T10:27:27.000Z",
            "text": "اللي اسمعه بطريق رجعتي حاليا",
            "attachments": {"media_keys": ["photo-1", "video-1"]},
        },
        "includes": {
            "users": [{"id": "user-1", "username": "pearlinredsea"}],
            "media": [
                {"media_key": "photo-1", "type": "photo", "url": "https://pbs.twimg.com/media/a.jpg"},
                {
                    "media_key": "video-1",
                    "type": "video",
                    "preview_image_url": "https://pbs.twimg.com/media/preview.jpg",
                    "variants": [{"content_type": "video/mp4", "bitrate": 256000, "url": "https://video.twimg.com/ext_tw_video/clip.mp4"}],
                },
            ],
        },
    }
    result = extract_capture(
        "https://twitter.com/pearlinredsea/status/123",
        "20260205102727",
        json.dumps(payload),
    )
    assert result["post_id"] == "123"
    assert result["text"] == "اللي اسمعه بطريق رجعتي حاليا"
    assert result["post_date"] == "2026-02-05T10:27:27.000Z"
    assert result["title"] == "@pearlinredsea"
    assert {item["kind"] for item in result["media"]} == {"photo", "video"}
    assert any(item["original_url"].endswith("clip.mp4") for item in result["media"])


def test_local_store_search_and_media(tmp_path: Path):
    store = ArchiveStore(tmp_path / "archive.sqlite3")
    store.initialize()
    item = {
        "post_id": "123",
        "text": "A searchable archived phrase",
        "post_date": "2020-01-02",
        "capture_timestamp": "20200102030405",
        "original_url": "https://twitter.com/test/status/123",
        "wayback_url": "https://web.archive.org/web/20200102030405/https://twitter.com/test/status/123",
        "title": "",
        "text_available": True,
        "media": [{
            "kind": "photo",
            "original_url": "https://pbs.twimg.com/media/a.jpg",
            "wayback_url": "https://web.archive.org/web/20200102030405id_/https://pbs.twimg.com/media/a.jpg",
        }],
    }
    store.save_post("test", item)
    assert store.search("searchable", "test")[0]["post_id"] == "123"
    assert store.media_items("test")[0]["kind"] == "photo"
    assert store.summary("test")["posts_with_text"] == 1
