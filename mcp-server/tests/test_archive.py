from pathlib import Path

import pytest

from twitter_archive_retriever_mcp.archive import (
    ArchiveStore,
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
