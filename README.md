# Twitter Archive Retriever

A provider-neutral local **stdio MCP server** for discovering and indexing publicly archived X/Twitter posts from the Internet Archive Wayback Machine. Connect it to any AI client that supports local MCP servers, including Claude, Gemini CLI, OpenAI Codex CLI, and other compatible clients. The server communicates directly with the public archive and does not require an AI-provider API key or hosted relay.

The repository also contains an optional website application. It is a separate interface with its own deployment requirements; it is not needed to use the MCP server with your preferred AI client.

## What the MCP server does

- `archive_x_account` discovers public Wayback status captures, retrieves available content, and stores it in a local SQLite database.
- `search_archived_posts` searches text from posts already indexed on the local computer.
- `list_archived_media` lists photo, video, and GIF candidates with source and Wayback links.
- `get_archive_summary` reports counts for an indexed account.

The server accepts a username, `@username`, or supported X/Twitter profile URL. See the [MCP setup guide](mcp-server/README.md) for installation and client configuration examples.

## How it works

1. The client passes a handle to the MCP server.
2. The server queries the Wayback Machine CDX index and fetches publicly accessible replay captures.
3. It extracts available post text and media references, then stores the results in a local SQLite database.
4. The same client can search the local index or list media references in later requests.

The standalone server sends archive requests to the Internet Archive from the user's computer. The connected AI client receives tool results according to that provider's own data-handling settings.

## Public archive limits

The tool can only retrieve material captured publicly by the Wayback Machine and still available for replay. A public-era capture may remain accessible after a post was deleted or an account was later deactivated or made private, but the tool cannot access content that was private when published. Capture coverage is incomplete, media files may not have been archived, and results should not be treated as a complete account history.

## Optional website application

The repository includes a separate web application with its own archive workflow, interface, database, and deployment configuration. Running or hosting that application is independent of configuring the local MCP server.

## Bundled archive snapshot

The repository includes a baseline dataset for four account collections. Counts describe the checked-in source snapshot, not a promise that every row is a unique post.

| Collection | Archive rows | Readable text | Recovered media |
| --- | ---: | ---: | ---: |
| `a7ubmama` | 1,428 | 1,377 | 10 |
| `ChoOcolateRamen` | 7,517 | 6,363 | 299 |
| `swaglcious` | 83 | 83 | 5 |
| `SSSOULJAWITCH_` | 1,926 capture rows | Not included in the supplied text index | Not included |
| **Total** | **10,954** | **7,823** | **314** |

The data files and preview media are part of this repository. Anyone who can access the repository can access those files; review them before changing the repository's visibility.

## Development

The MCP server requires Python 3.11+, `uv`, and Internet access to `web.archive.org`.

```sh
uv sync --project mcp-server --extra test
uv run --project mcp-server pytest mcp-server/tests
uv run --project mcp-server twitter-archive-retriever-mcp
```

Use the executable through a local MCP client configuration rather than as an interactive terminal program. The [MCP setup guide](mcp-server/README.md) includes client-specific examples and explains the server's data handling and limitations.
