#!/usr/bin/env python3
"""Build lightweight image/video poster previews from the existing Wayback media ZIPs."""
from __future__ import annotations

import csv
import io
import json
import re
import subprocess
import tempfile
import zipfile
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "client" / "public"
PACKAGES = {
    "a7ubmama": Path("/home/ubuntu/a7ubmama_wayback_media_package.zip"),
    "ChoOcolateRamen": Path("/home/ubuntu/choocolateramen_wayback_media_package.zip"),
    "swaglcious": Path("/home/ubuntu/swaglcious_wayback_media_package.zip"),
}
SLUGS = {"a7ubmama": "a7ubmama", "ChoOcolateRamen": "choocolateramen", "swaglcious": "swaglcious"}
MEDIA_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".webm"}


def first_url(value: str) -> str:
    for part in re.split(r"[\s,]+", value or ""):
        if part.startswith("https://") or part.startswith("http://"):
            return part
    return ""


def read_manifest(archive: zipfile.ZipFile) -> dict[str, dict[str, str]]:
    manifest_name = next((n for n in archive.namelist() if n.lower().endswith("manifest.csv")), None)
    if not manifest_name:
        return {}
    content = archive.read(manifest_name).decode("utf-8-sig", errors="replace")
    rows = csv.DictReader(io.StringIO(content))
    mapped: dict[str, dict[str, str]] = {}
    for row in rows:
        asset_id = row.get("asset_id") or row.get("media_id") or ""
        filename = row.get("file") or ""
        if asset_id:
            mapped[asset_id] = row
        if filename:
            mapped[Path(filename).stem] = row
    return mapped


def save_image(data: bytes, output: Path) -> bool:
    try:
        with Image.open(io.BytesIO(data)) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((720, 720), Image.Resampling.LANCZOS)
            output.parent.mkdir(parents=True, exist_ok=True)
            image.save(output, "WEBP", quality=79, method=5)
        return True
    except Exception as exc:
        print(f"  image preview failed {output.name}: {exc}")
        return False


def save_video_poster(data: bytes, output: Path) -> bool:
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="wayback-media-") as directory:
        source = Path(directory) / "source.mp4"
        source.write_bytes(data)
        result = subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", "0.5", "-i", str(source),
             "-frames:v", "1", "-vf", "scale='min(720,iw)':-2", "-c:v", "libwebp", "-quality", "78", str(output)],
            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=False,
        )
        if result.returncode == 0 and output.exists() and output.stat().st_size:
            return True
        result = subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source), "-frames:v", "1",
             "-vf", "scale='min(720,iw)':-2", "-c:v", "libwebp", "-quality", "78", str(output)],
            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=False,
        )
        return result.returncode == 0 and output.exists() and output.stat().st_size > 0


def main() -> None:
    records: list[dict] = []
    for account, package in PACKAGES.items():
        if not package.exists():
            print(f"Skip missing package: {package}")
            continue
        slug = SLUGS[account]
        media_dir = OUT / "media" / slug
        media_dir.mkdir(parents=True, exist_ok=True)
        count = 0
        with zipfile.ZipFile(package) as archive:
            manifest = read_manifest(archive)
            names = [n for n in archive.namelist() if Path(n).suffix.lower() in MEDIA_SUFFIXES and "/" in n]
            for name in names:
                path = Path(name)
                asset_id = path.stem
                row = manifest.get(asset_id, {})
                kind = "video" if path.suffix.lower() in {".mp4", ".mov", ".webm"} else "photo"
                preview_path = media_dir / f"{asset_id}.webp"
                data = archive.read(name)
                ok = save_video_poster(data, preview_path) if kind == "video" else save_image(data, preview_path)
                if not ok:
                    continue
                post_url = first_url(row.get("source_tweet_urls") or row.get("source_status_urls") or row.get("source_tweet_url") or "")
                capture_url = first_url(row.get("archived_capture_urls") or row.get("archived_snapshot_urls") or "")
                post_text = row.get("post_text", "") or ""
                records.append({
                    "id": f"{slug}:{asset_id}",
                    "account": account,
                    "kind": kind,
                    "filename": path.name,
                    "previewUrl": f"/media/{slug}/{asset_id}.webp",
                    "sizeBytes": len(data),
                    "postText": post_text,
                    "originalUrl": post_url,
                    "waybackUrl": capture_url,
                })
                count += 1
        print(f"{account}: generated {count} preview(s)")

    records.sort(key=lambda item: (item["account"].lower(), item["kind"], item["filename"].lower()))
    manifest_path = OUT / "data" / "media-manifest.json"
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps({"assetCount": len(records), "assets": records}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {len(records)} media items to {manifest_path} ({manifest_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
