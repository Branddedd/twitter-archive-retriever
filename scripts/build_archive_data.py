#!/usr/bin/env python3
"""Normalize the Wayback project CSVs into a static browser-searchable JSON bundle."""
from __future__ import annotations

import csv
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "source-data"
OUTPUT = ROOT / "client" / "public" / "data" / "archive-records.json"

COLLECTIONS = [
    {
        "handle": "a7ubmama",
        "label": "a7ubmama",
        "text_file": "a7ubmama_wayback_text_index.csv",
        "link_file": "a7ubmama_wayback_archive_links.csv",
        "source_file": "a7ubmama_wayback_text_index.csv",
        "archive_only": False,
        "note": "1,428 indexed status records; 51 captures have no readable text in the supplied retries.",
    },
    {
        "handle": "ChoOcolateRamen",
        "label": "ChoOcolateRamen",
        "text_file": "choocolateramen_wayback_text_index.csv",
        "link_file": "choocolateramen_wayback_archive_links.csv",
        "source_file": "choocolateramen_wayback_text_index.csv",
        "archive_only": False,
        "note": "7,517 indexed status records; 1,154 have no readable text. Post dates are missing for some rows.",
    },
    {
        "handle": "swaglcious",
        "label": "swaglcious",
        "text_file": "swaglcious_wayback_text_index.csv",
        "link_file": "swaglcious_wayback_archive_links.csv",
        "source_file": "swaglcious_wayback_text_index.csv",
        "archive_only": False,
        "note": "83 indexed status records; all 83 have readable text in the supplied index.",
    },
    {
        "handle": "SSSOULJAWITCH_",
        "label": "SSSOULJAWITCH_",
        "capture_file": "ssouljawitch_wayback_archives.csv",
        "source_file": "ssouljawitch_wayback_archives.csv",
        "archive_only": True,
        "note": "Capture inventory only: no post-text index was supplied. 1,926 capture rows cover 1,920 distinct original URLs.",
    },
]


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def capture_date(timestamp: str) -> str:
    digits = re.sub(r"\D", "", timestamp or "")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}" if len(digits) >= 8 else ""


def post_id_from_url(url: str) -> str:
    match = re.search(r"/status/(\d+)", url or "")
    return match.group(1) if match else ""


def tidy_snapshot(url: str) -> str:
    # If the link inventory is missing, convert a raw JSON replay path to the
    # corresponding ordinary replay path rather than showing raw JSON to readers.
    return (url or "").replace("/id_/", "/")


def normalize_text_collection(spec: dict) -> tuple[list[dict], dict]:
    rows = read_csv(SOURCE / spec["text_file"])
    link_rows = read_csv(SOURCE / spec["link_file"])
    links: dict[str, dict[str, str]] = {}
    for row in link_rows:
        pid = row.get("post_id") or row.get("Post ID") or post_id_from_url(
            row.get("original_status_url") or row.get("Original status URL") or ""
        )
        if pid:
            links[pid] = row

    records: list[dict] = []
    for row in rows:
        pid = row.get("Post ID", "")
        link = links.get(pid, {})
        original = row.get("Original status URL") or link.get("original_status_url") or link.get("Original status URL", "")
        timestamp = row.get("Wayback capture timestamp (UTC)") or link.get("capture_timestamp_utc") or link.get("Wayback capture timestamp (UTC)", "")
        replay = link.get("wayback_replay_url") or link.get("Wayback replay URL") or row.get("Wayback replay URL", "")
        raw = (
            link.get("raw_replay_url")
            or link.get("raw_json_replay_url")
            or link.get("Raw JSON replay URL")
            or row.get("Raw JSON replay URL", "")
        )
        records.append(
            {
                "key": f"{spec['handle']}:{pid or timestamp}",
                "account": spec["handle"],
                "recordType": "post",
                "postId": pid,
                "text": row.get("Post text", "") or "",
                "hasText": bool((row.get("Post text", "") or "").strip()),
                "postDate": (row.get("Post date (UTC)") or "")[:10],
                "captureTimestamp": re.sub(r"\D", "", timestamp or ""),
                "captureDate": capture_date(timestamp),
                "originalUrl": original,
                "waybackUrl": tidy_snapshot(replay),
                "rawJsonUrl": raw,
                "captureResult": row.get("Capture result", ""),
                "sourceStatus": link.get("cdx_status") or link.get("source_status_code") or "",
                "mimeType": link.get("mimetype") or link.get("source_mime_type") or "",
            }
        )
    readable = sum(record["hasText"] for record in records)
    dates = [record["captureDate"] for record in records if record["captureDate"]]
    summary = {
        "handle": spec["handle"],
        "label": spec["label"],
        "rowCount": len(records),
        "readableCount": readable,
        "unavailableTextCount": len(records) - readable,
        "dateStart": min(dates) if dates else "",
        "dateEnd": max(dates) if dates else "",
        "archiveOnly": False,
        "sourceFile": spec["source_file"],
        "coverageNote": spec["note"],
    }
    return records, summary


def normalize_capture_inventory(spec: dict) -> tuple[list[dict], dict]:
    rows = read_csv(SOURCE / spec["capture_file"])
    records: list[dict] = []
    for index, row in enumerate(rows):
        original = row.get("Original URL", "")
        timestamp = row.get("Capture timestamp (UTC)", "")
        records.append(
            {
                "key": f"{spec['handle']}:{index}:{timestamp}",
                "account": spec["handle"],
                "recordType": "capture",
                "postId": post_id_from_url(original),
                "text": "",
                "hasText": False,
                "postDate": "",
                "captureTimestamp": re.sub(r"\D", "", timestamp or ""),
                "captureDate": capture_date(timestamp),
                "originalUrl": original,
                "waybackUrl": row.get("Wayback snapshot URL", ""),
                "rawJsonUrl": "",
                "captureResult": f"Archive capture HTTP {row.get('Status', 'unknown')}",
                "sourceStatus": row.get("Status", ""),
                "mimeType": row.get("MIME type", ""),
            }
        )
    dates = [record["captureDate"] for record in records if record["captureDate"]]
    summary = {
        "handle": spec["handle"],
        "label": spec["label"],
        "rowCount": len(records),
        "readableCount": 0,
        "unavailableTextCount": len(records),
        "dateStart": min(dates) if dates else "",
        "dateEnd": max(dates) if dates else "",
        "archiveOnly": True,
        "sourceFile": spec["source_file"],
        "coverageNote": spec["note"],
    }
    return records, summary


def main() -> None:
    all_records: list[dict] = []
    summaries: list[dict] = []
    for spec in COLLECTIONS:
        if spec["archive_only"]:
            records, summary = normalize_capture_inventory(spec)
        else:
            records, summary = normalize_text_collection(spec)
        all_records.extend(records)
        summaries.append(summary)

    all_records.sort(key=lambda row: row["captureTimestamp"], reverse=True)
    payload = {
        "recordCount": len(all_records),
        "readableTextCount": sum(row["hasText"] for row in all_records),
        "collections": summaries,
        "records": all_records,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {len(all_records):,} records / {payload['readableTextCount']:,} readable texts to {OUTPUT} ({OUTPUT.stat().st_size:,} bytes)")
    for summary in summaries:
        print(f"  @{summary['handle']}: {summary['rowCount']:,} rows; {summary['readableCount']:,} with text; {summary['dateStart']} to {summary['dateEnd']}")


if __name__ == "__main__":
    main()
