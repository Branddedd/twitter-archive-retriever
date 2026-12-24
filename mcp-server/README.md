# Twitter Archive Retriever MCP

A local, provider-neutral Model Context Protocol server for indexing public X/Twitter status captures from the Internet Archive Wayback Machine. It runs over stdio, so an MCP-capable desktop or CLI assistant starts the server on the user's computer. It queries the Internet Archive directly and keeps the index in local SQLite.

It may find posts captured while an account was public even if they were later deleted or the account later became private or deactivated. It cannot access posts that were private when published, and archive coverage is incomplete.

## Tools

- `archive_x_account`: query Wayback CDX for public status captures, retrieve available replay pages, extract visible text and media references, and save results to local SQLite. The default cap is 100 statuses per call; the maximum is 500.
- `search_archived_posts`: search indexed post text and return capture and source links.
- `list_archived_media`: list photo, video, and GIF candidates found in indexed pages, with Wayback replay links. A candidate link is not a guarantee that the asset still loads.
- `get_archive_summary`: show counts for an indexed account.

The index is saved at `~/.twitter-archive-retriever/archive.sqlite3` by default. Set `TWITTER_ARCHIVE_MCP_DB` to use another local path. The server does not send indexed results or target profiles to an AI provider; the connected AI client receives tool outputs according to that client's own data-handling settings.

## Connect from an AI client

The project is not published to PyPI yet. These examples install the package from the GitHub subdirectory using `uvx`; they do not require cloning the full website repo. Install [uv](https://docs.astral.sh/uv/) first. The first connection downloads the package and its dependencies.

### Claude Code

```sh
claude mcp add twitter-archive -- uvx --from "git+https://github.com/Branddedd/twitter-archive-retriever.git#subdirectory=mcp-server" twitter-archive-retriever-mcp
```

For Claude Desktop, add an stdio server in its MCP settings with command `uvx` and args:

```json
["--from", "git+https://github.com/Branddedd/twitter-archive-retriever.git#subdirectory=mcp-server", "twitter-archive-retriever-mcp"]
```

### Gemini CLI

Add this under `mcpServers` in `~/.gemini/settings.json`:

```json
{
  "mcpServers": {
    "twitter-archive": {
      "command": "uvx",
      "args": [
        "--from",
        "git+https://github.com/Branddedd/twitter-archive-retriever.git#subdirectory=mcp-server",
        "twitter-archive-retriever-mcp"
      ]
    }
  }
}
```

### OpenAI Codex CLI

```sh
codex mcp add twitter-archive -- uvx --from "git+https://github.com/Branddedd/twitter-archive-retriever.git#subdirectory=mcp-server" twitter-archive-retriever-mcp
```

### ChatGPT desktop

In **Settings → MCP servers → Add server**, choose **STDIO**. Set command to `uvx` and args to:

```json
["--from", "git+https://github.com/Branddedd/twitter-archive-retriever.git#subdirectory=mcp-server", "twitter-archive-retriever-mcp"]
```

The steps above are for local MCP-capable clients. A GitHub URL alone does not connect a server to an AI account, and support varies by client surface. See the [reference Wayback MCP repository](https://github.com/lakshyamehta03/wayback-machine-mcp) for another stdio server's setup pattern.

## Run from a local clone

Requirements: Python 3.11+, `uv`, an MCP-capable stdio client, and Internet access to `web.archive.org`.

```sh
uv sync --project mcp-server
uv run --project mcp-server twitter-archive-retriever-mcp
```

Use the command through an MCP client configuration rather than running it as an interactive terminal program. For a cloned repository, configure command `uv` with args `run`, `--project`, `/absolute/path/to/twitter-archive-retriever/mcp-server`, and `twitter-archive-retriever-mcp`.

## Example requests

- “Index up to 100 public Wayback captures for `@example_account`.”
- “Search my indexed `example_account` posts for `launch` and show the archived links.”
- “List the media references from the `example_account` captures and separate photos from videos.”

## Data sources, privacy, and limits

- The server makes requests from the user's computer to the Internet Archive CDX endpoint and Wayback replay pages. It uses no X/Twitter login or private endpoint.
- Target handles, retrieved page content, and the SQLite index remain in the local process/database. The AI client receives tool results for its response; follow that provider's policies for anything sent to its model.
- Anonymous Internet Archive requests may be rate-limited or fail. The server retries transient errors a bounded number of times.
- It searches common `twitter.com`, `mobile.twitter.com`, and `x.com` status URL patterns. Other URL forms, unindexed captures, inaccessible snapshots, and content not present in saved HTML can be missed.
- Text and media extraction is best-effort. Media references may not replay, and this version does not download full video files.
- A successful crawl is not a complete or authoritative account history. Keep Wayback timestamps and replay URLs with any further analysis.

## Development and tests

```sh
uv sync --project mcp-server --extra test
uv run --project mcp-server pytest mcp-server/tests
```
