from __future__ import annotations

import asyncio
import html
import json
import os
import re
import sqlite3
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlparse

import httpx
from bs4 import BeautifulSoup

CDX_ENDPOINT = "https://web.archive.org/cdx/search/cdx"
WAYBACK_ROOT = "https://web.archive.org/web/"
USER_AGENT = "TwitterArchiveRetrieverMCP/0.1 (+https://github.com/Branddedd/twitter-archive-retriever)"
MAX_POSTS = 500
MAX_CDX_ROWS_PER_DOMAIN = 5000
MAX_CONCURRENCY = 6
RETRY_DELAYS = (0.4, 1.0)
PROFILE_RE = re.compile(r"^@?[A-Za-z0-9_]{1,15}$")
STATUS_RE = re.compile(r"/status/(\d+)", re.IGNORECASE)
MEDIA_HOSTS = {"pbs.twimg.com", "video.twimg.com", "twimg.com"}


def normalize_handle(value: str) -> str:
    """Accept an X/Twitter handle or a profile URL and return the bare handle."""
    value = value.strip()
    if value.startswith("https://") or value.startswith("http://"):
        parsed = urlparse(value)
        host = parsed.hostname.lower().removeprefix("www.") if parsed.hostname else ""
        path_parts = [part for part in parsed.path.split("/") if part]
        if parsed.scheme != "https" or host not in {"x.com", "twitter.com"} or len(path_parts) != 1:
            raise ValueError("Use a username or an https://x.com/username or https://twitter.com/username profile URL.")
        value = path_parts[0]
    value = value.removeprefix("@").strip()
    if not PROFILE_RE.fullmatch(value) or value.lower() in {"home", "explore", "search", "i", "hashtag"}:
        raise ValueError("The profile handle must be 1–15 letters, numbers, or underscores.")
    return value


def status_id_from_url(original_url: str) -> str | None:
    match = STATUS_RE.search(urlparse(original_url).path)
    return match.group(1) if match else None


def _extract_json_capture(original_url: str, timestamp: str, payload: dict[str, Any]) -> dict[str, Any] | None:
    tweet = payload.get("data")
    if not isinstance(tweet, dict):
        return None

    note = tweet.get("note_tweet")
    note_text = note.get("text", "") if isinstance(note, dict) else ""
    text = str(note_text or tweet.get("text") or tweet.get("full_text") or "").strip()
    status_id = str(tweet.get("id") or status_id_from_url(original_url) or "")
    author_id = str(tweet.get("author_id") or "")
    includes = payload.get("includes") if isinstance(payload.get("includes"), dict) else {}
    users = includes.get("users", [])
    author = next((user for user in users if isinstance(user, dict) and str(user.get("id", "")) == author_id), {})
    username = str(author.get("username", ""))

    attachments = tweet.get("attachments") if isinstance(tweet.get("attachments"), dict) else {}
    media_keys = set(attachments.get("media_keys", []))
    media_entries = []
    entities = tweet.get("entities") if isinstance(tweet.get("entities"), dict) else {}
    if isinstance(entities.get("media"), list):
        media_entries.extend(item for item in entities["media"] if isinstance(item, dict))
    included_media = includes.get("media", [])
    if isinstance(included_media, list):
        media_entries.extend(
            item for item in included_media
            if isinstance(item, dict) and (not media_keys or item.get("media_key") in media_keys)
        )

    candidates: list[tuple[str, str]] = []
    for item in media_entries:
        media_type = str(item.get("type") or item.get("media_type") or "").lower()
        if media_type in {"video", "animated_gif", "gif"}:
            video_info = item.get("video_info") if isinstance(item.get("video_info"), dict) else {}
            variants = video_info.get("variants", item.get("variants", []))
            variants = [v for v in variants if isinstance(v, dict) and v.get("url")]
            mp4_variants = [v for v in variants if "mp4" in str(v.get("content_type", "")).lower()]
            chosen = max(mp4_variants or variants, key=lambda v: int(v.get("bitrate", 0) or 0), default={})
            if chosen.get("url"):
                candidates.append((str(chosen["url"]), "video" if media_type == "video" else "gif"))
            preview = item.get("preview_image_url") or item.get("media_url_https") or item.get("media_url")
            if preview:
                candidates.append((str(preview), "photo"))
        else:
            image = item.get("media_url_https") or item.get("media_url") or item.get("url") or item.get("preview_image_url")
            if image:
                candidates.append((str(image), "photo"))

    media: list[dict[str, str]] = []
    seen: set[str] = set()
    for raw_url, suggested_kind in candidates:
        parsed = urlparse(raw_url)
        host = (parsed.hostname or "").lower()
        if host not in MEDIA_HOSTS and not host.endswith(".twimg.com"):
            continue
        if raw_url in seen:
            continue
        seen.add(raw_url)
        media.append({
            "kind": suggested_kind,
            "original_url": raw_url,
            "wayback_url": wayback_url(timestamp, raw_url, "id_"),
        })

    return {
        "post_id": status_id,
        "text": text,
        "post_date": str(tweet.get("created_at") or ""),
        "capture_timestamp": timestamp,
        "original_url": original_url,
        "wayback_url": wayback_url(timestamp, original_url),
        "title": f"@{username}" if username else "",
        "media": media,
        "text_available": bool(text),
    }


def wayback_url(timestamp: str, original_url: str, modifier: str = "") -> str:
    return f"{WAYBACK_ROOT}{timestamp}{modifier}/{original_url}"


def parse_cdx_json(payload: Any) -> list[dict[str, str]]:
    if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[0], list):
        return []
    columns = [str(value) for value in payload[0]]
    records: list[dict[str, str]] = []
    for row in payload[1:]:
        if isinstance(row, list) and len(row) == len(columns):
            records.append({columns[index]: str(value) for index, value in enumerate(row)})
    return records


def _meta(soup: BeautifulSoup, *selectors: tuple[str, str]) -> str:
    for attribute, value in selectors:
        node = soup.find("meta", attrs={attribute: value})
        content = node.get("content", "").strip() if node else ""
        if content:
            return html.unescape(content)
    return ""


def extract_capture(original_url: str, timestamp: str, html_text: str) -> dict[str, Any]:
    """Extract what is present in one archived HTML response; never infer missing text."""
    try:
        payload = json.loads(html_text)
    except (TypeError, json.JSONDecodeError):
        payload = None
    if isinstance(payload, dict):
        json_result = _extract_json_capture(original_url, timestamp, payload)
        if json_result is not None:
            return json_result

    soup = BeautifulSoup(html_text, "html.parser")
    text = _meta(
        soup,
        ("property", "og:description"),
        ("name", "twitter:description"),
        ("name", "description"),
    )
    if not text:
        tweet = soup.select_one('[data-testid="tweetText"]') or soup.select_one("article")
        if tweet:
            text = tweet.get_text(" ", strip=True)
    post_date = _meta(
        soup,
        ("property", "article:published_time"),
        ("name", "twitter:data1"),
    )
    title = _meta(soup, ("property", "og:title"), ("name", "twitter:title"))
    status_id = status_id_from_url(original_url)

    media: list[dict[str, str]] = []
    seen: set[str] = set()
    candidates: list[tuple[str, str]] = []
    for prop in ("og:image", "twitter:image", "og:video", "og:video:url", "twitter:player:stream"):
        content = _meta(soup, ("property", prop), ("name", prop))
        if content:
            candidates.append((content, "video" if "video" in prop else "photo"))
    for node in soup.select("img[src], video[src], video source[src], source[src]"):
        src = str(node.get("src", "")).strip()
        if src:
            candidates.append((src, "video" if node.name in {"video", "source"} else "photo"))

    for raw_url, suggested_kind in candidates:
        parsed = urlparse(raw_url)
        host = (parsed.hostname or "").lower()
        if host not in MEDIA_HOSTS and not host.endswith(".twimg.com"):
            continue
        if raw_url in seen:
            continue
        seen.add(raw_url)
        path = parsed.path.lower()
        kind = "video" if "video.twimg.com" in host or suggested_kind == "video" else "gif" if path.endswith(".gif") else "photo"
        media.append({
            "kind": kind,
            "original_url": raw_url,
            "wayback_url": wayback_url(timestamp, raw_url, "id_"),
        })

    return {
        "post_id": status_id or "",
        "text": text,
        "post_date": post_date,
        "capture_timestamp": timestamp,
        "original_url": original_url,
        "wayback_url": wayback_url(timestamp, original_url),
        "title": title,
        "media": media,
        "text_available": bool(text),
    }


@dataclass
class ArchiveStore:
    path: Path

    @classmethod
    def from_environment(cls) -> "ArchiveStore":
        configured = os.environ.get("TWITTER_ARCHIVE_MCP_DB")
        default = Path.home() / ".twitter-archive-retriever" / "archive.sqlite3"
        path = Path(configured).expanduser() if configured else default
        path.parent.mkdir(parents=True, exist_ok=True)
        store = cls(path)
        store.initialize()
        return store

    def initialize(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.path) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS posts (
                handle TEXT NOT NULL,
                post_id TEXT NOT NULL,
                text TEXT NOT NULL DEFAULT '',
                post_date TEXT NOT NULL DEFAULT '',
                capture_timestamp TEXT NOT NULL,
                original_url TEXT NOT NULL,
                wayback_url TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT '',
                text_available INTEGER NOT NULL DEFAULT 0,
                indexed_at INTEGER NOT NULL,
                PRIMARY KEY (handle, post_id)
            )""")
            db.execute("""CREATE TABLE IF NOT EXISTS media (
                handle TEXT NOT NULL,
                post_id TEXT NOT NULL,
                kind TEXT NOT NULL,
                original_url TEXT NOT NULL,
                wayback_url TEXT NOT NULL,
                PRIMARY KEY (handle, post_id, wayback_url)
            )""")
            db.execute("CREATE INDEX IF NOT EXISTS posts_text_idx ON posts(handle, text_available)")

    def save_post(self, handle: str, item: dict[str, Any]) -> None:
        post_id = item.get("post_id") or item["original_url"]
        with sqlite3.connect(self.path) as db:
            db.execute("""INSERT INTO posts
                (handle, post_id, text, post_date, capture_timestamp, original_url, wayback_url, title, text_available, indexed_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(handle, post_id) DO UPDATE SET
                    text=CASE WHEN excluded.text != '' THEN excluded.text ELSE posts.text END,
                    post_date=CASE WHEN excluded.post_date != '' THEN excluded.post_date ELSE posts.post_date END,
                    capture_timestamp=excluded.capture_timestamp,
                    original_url=excluded.original_url,
                    wayback_url=excluded.wayback_url,
                    title=CASE WHEN excluded.title != '' THEN excluded.title ELSE posts.title END,
                    text_available=MAX(posts.text_available, excluded.text_available),
                    indexed_at=excluded.indexed_at""",
                (handle, post_id, item.get("text", ""), item.get("post_date", ""), item["capture_timestamp"], item["original_url"], item["wayback_url"], item.get("title", ""), int(item.get("text_available", False)), int(time.time())))
            for asset in item.get("media", []):
                db.execute("""INSERT OR IGNORE INTO media (handle, post_id, kind, original_url, wayback_url)
                    VALUES (?, ?, ?, ?, ?)""",
                    (handle, post_id, asset["kind"], asset["original_url"], asset["wayback_url"]))

    def search(self, query: str, handle: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
        params: list[Any] = [f"%{query}%"]
        where = "text LIKE ?"
        if handle:
            where += " AND handle = ?"
            params.append(handle)
        params.append(limit)
        with sqlite3.connect(self.path) as db:
            db.row_factory = sqlite3.Row
            rows = db.execute(f"SELECT * FROM posts WHERE {where} ORDER BY capture_timestamp DESC LIMIT ?", params).fetchall()
            return [dict(row) for row in rows]

    def media_items(self, handle: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        params: list[Any] = []
        where = ""
        if handle:
            where = "WHERE handle = ?"
            params.append(handle)
        params.append(limit)
        with sqlite3.connect(self.path) as db:
            db.row_factory = sqlite3.Row
            rows = db.execute(f"SELECT * FROM media {where} ORDER BY handle, post_id LIMIT ?", params).fetchall()
            return [dict(row) for row in rows]

    def summary(self, handle: str) -> dict[str, Any]:
        with sqlite3.connect(self.path) as db:
            posts = db.execute("SELECT COUNT(*), SUM(text_available) FROM posts WHERE handle = ?", (handle,)).fetchone()
            media = db.execute("SELECT COUNT(*) FROM media WHERE handle = ?", (handle,)).fetchone()
        return {"handle": handle, "indexed_posts": posts[0] or 0, "posts_with_text": posts[1] or 0, "media_candidates": media[0] or 0}


async def _get_cdx_rows(client: httpx.AsyncClient, handle: str, domain: str) -> list[dict[str, str]]:
    params = {
        "url": f"https://{domain}/{handle}/status/*",
        "output": "json",
        "fl": "timestamp,original,statuscode,mimetype,digest",
        "collapse": "urlkey",
        "limit": str(MAX_CDX_ROWS_PER_DOMAIN),
    }
    last_error: Exception | None = None
    for attempt in range(3):
        try:
            response = await client.get(CDX_ENDPOINT, params=params)
            if response.status_code == 429 or response.status_code >= 500:
                if attempt < 2:
                    retry_after = response.headers.get("Retry-After")
                    delay = float(retry_after) if retry_after and retry_after.isdigit() else RETRY_DELAYS[attempt]
                    await asyncio.sleep(min(delay, 5.0))
                    continue
            response.raise_for_status()
            return parse_cdx_json(response.json())
        except (httpx.HTTPError, ValueError) as exc:
            last_error = exc
            if attempt < 2:
                await asyncio.sleep(RETRY_DELAYS[attempt])
                continue
    raise RuntimeError(f"Wayback CDX query failed for {params['url']}: {last_error}") from last_error


async def discover_statuses(client: httpx.AsyncClient, handle: str) -> list[dict[str, str]]:
    domains = ("twitter.com", "mobile.twitter.com", "x.com")
    results: dict[str, dict[str, str]] = {}
    for domain in domains:
        for row in await _get_cdx_rows(client, handle, domain):
            original = row.get("original", "")
            status_id = status_id_from_url(original)
            timestamp = row.get("timestamp", "")
            if not status_id or not timestamp:
                continue
            current = results.get(status_id)
            if current is None or timestamp > current["timestamp"]:
                results[status_id] = {**row, "post_id": status_id}
    return sorted(results.values(), key=lambda row: row["timestamp"], reverse=True)


async def retrieve_capture(client: httpx.AsyncClient, row: dict[str, str]) -> dict[str, Any] | None:
    url = wayback_url(row["timestamp"], row["original"], "id_")
    for attempt in range(3):
        try:
            response = await client.get(url)
            response.raise_for_status()
            parsed = extract_capture(row["original"], row["timestamp"], response.text)
            if parsed["text_available"] or parsed["media"]:
                return parsed
        except httpx.HTTPError:
            pass
        if attempt < 2:
            await asyncio.sleep(RETRY_DELAYS[attempt])
    return extract_capture(row["original"], row["timestamp"], "")


async def index_profile(handle: str, max_posts: int, store: ArchiveStore) -> dict[str, Any]:
    handle = normalize_handle(handle)
    max_posts = max(1, min(int(max_posts), MAX_POSTS))
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(30.0, connect=10.0),
        follow_redirects=True,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json,text/html,*/*"},
    ) as client:
        discovered = await discover_statuses(client, handle)
        selected = discovered[:max_posts]
        semaphore = asyncio.Semaphore(MAX_CONCURRENCY)

        async def process(row: dict[str, str]) -> dict[str, Any] | None:
            async with semaphore:
                return await retrieve_capture(client, row)

        results = await asyncio.gather(*(process(row) for row in selected), return_exceptions=True)

    indexed = 0
    text_count = 0
    media_count = 0
    failed = 0
    for result in results:
        if isinstance(result, Exception) or result is None:
            failed += 1
            continue
        store.save_post(handle, result)
        indexed += 1
        text_count += int(result["text_available"])
        media_count += len(result["media"])
        failed += int(not result["text_available"] and not result["media"])
    return {
        "handle": handle,
        "profile_url": f"https://twitter.com/{handle}",
        "unique_statuses_found": len(discovered),
        "statuses_selected": len(selected),
        "captures_indexed": indexed,
        "posts_with_text": text_count,
        "media_candidates": media_count,
        "failed_or_empty_captures": failed,
        "truncated": len(discovered) > len(selected),
        "limit": max_posts,
        "coverage_note": "Results are limited to publicly archived status captures that Wayback exposes and serves. Missing text or media remains a gap; the server does not access private-at-publication posts.",
        "database_path": str(store.path),
    }
