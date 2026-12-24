from __future__ import annotations

from mcp.server.fastmcp import FastMCP

from .archive import ArchiveStore, index_profile, normalize_handle

mcp = FastMCP(
    "Twitter Archive Retriever",
    instructions=(
        "Search only records preserved by the public Internet Archive Wayback Machine. "
        "A later-deleted or later-private post is discoverable only if a public-era capture exists. "
        "Do not claim complete account coverage or access to posts that were private when published. "
        "Keep capture timestamps and Wayback source links with search results."
    ),
)
store = ArchiveStore.from_environment()


@mcp.tool()
async def archive_x_account(profile: str, max_posts: int = 100) -> dict:
    """Index up to max_posts public X/Twitter status captures for a handle or profile URL.

    This performs bounded requests to Internet Archive CDX and replay endpoints and saves
    recovered text and media links in a local SQLite database. The default limit is 100;
    the maximum is 500. It cannot recover uncaptured or private-at-publication content.
    """
    return await index_profile(profile, max_posts, store)


@mcp.tool()
def search_archived_posts(query: str, handle: str | None = None, limit: int = 50) -> dict:
    """Search the local index by a word or phrase and return original and Wayback links."""
    if not query.strip():
        raise ValueError("Enter a non-empty search term.")
    normalized = normalize_handle(handle) if handle else None
    limit = max(1, min(int(limit), 200))
    results = store.search(query.strip(), normalized, limit)
    return {"query": query, "handle": normalized, "count": len(results), "results": results}


@mcp.tool()
def list_archived_media(handle: str | None = None, limit: int = 100) -> dict:
    """List media candidates extracted from indexed archived pages, with Wayback replay links."""
    normalized = normalize_handle(handle) if handle else None
    limit = max(1, min(int(limit), 500))
    results = store.media_items(normalized, limit)
    return {
        "handle": normalized,
        "count": len(results),
        "results": results,
        "note": "These are media references found in archived pages. Check each Wayback replay link; availability is not guaranteed.",
    }


@mcp.tool()
def get_archive_summary(handle: str) -> dict:
    """Return counts for an account already indexed in the local archive database."""
    return store.summary(normalize_handle(handle))


def main() -> None:
    # MCP stdio reserves stdout for protocol messages; logs must go to stderr.
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
