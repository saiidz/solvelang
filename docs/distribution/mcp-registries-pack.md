# MCP Registry Submission Packs (Approval-Gated)

> **APPROVAL REQUIRED — DO NOT SUBMIT EXTERNALLY.**
> These packs prepare verified metadata and manifests for the Official MCP Registry, Smithery, and Glama. Nothing has been published or submitted externally.

## Verified source facts (checked 2026-12-24)

| Fact | Value | Grade |
| --- | --- | --- |
| Public repository | `https://github.com/saiidz/solvelang` | VERIFIED |
| npm package | `@solvelang/mcp-server` version `0.5.0` | VERIFIED (`npm view`) |
| npm CLI binary | `solvelang-mcp` -> `dist/src/index.js` | VERIFIED (`npm view`) |
| Node engine | `>=20` | VERIFIED (`npm view`) |
| License | `MIT` | VERIFIED (`npm view`) |
| Local stdio tool count | 32 read-only tools (published v0.5.0) | VERIFIED (`site/public/capabilities.json`, `site/public/llms.txt`) |
| Remote endpoint | `https://mcp.solve-lang.com/mcp` (Streamable HTTP, POST-only, stateless) | VERIFIED (`site/app/(english)/mcp/page.tsx`, `GET` HTTP 405) |
| Remote auth model | Anonymous read-only tier (10 tools, 15 req/min) or `Authorization: Bearer <slmcp_...>` (60 req/min); **no OAuth** | VERIFIED (`site/app/(english)/mcp/page.tsx`, `mcp-setup/page.tsx`) |
| Remote request cap | 4 MiB per request | VERIFIED (`site/app/(english)/mcp/page.tsx`) |
| Glama manifest | `glama.json` (`maintainers: ["saiidz"]`) | VERIFIED (repo root) |
| Glama connector URL | `https://glama.ai/mcp/connectors/io.github.saiidz/solvelang` (note: `/mcp/servers/saiidz/solvelang` returns HTTP 404) | VERIFIED (HTTP 200 / 404) |
| Glama badge SVGs | `/mcp/connectors/io.github.saiidz/solvelang/badges/score.svg` and `/mcp/servers/saiidz/solvelang/badges/score.svg` | VERIFIED (both HTTP 200) |
| Serverdex badge | `https://serverdex.io/server/io-github-saiidz-solvelang` | VERIFIED (`site/app/(english)/mcp/page.tsx`) |
| Docs & legal URLs | `/mcp/`, `/mcp-setup/`, `/docs/mcp-server-local-setup/`, `/docs/remote-mcp-endpoint/`, `/privacy-policy/`, `/terms/`, `/support/` | VERIFIED (`site/app/i18n/routes.ts`) |
| Security boundary | Read-only by design; never executes repository code, never mutates files, never downgrades invalid tokens | VERIFIED (`site/public/llms.txt`) |

---

## 1. Official MCP Registry (`registry.modelcontextprotocol.io`)

- **Current registry status:** `NOT CHECKED` against live registry API (requires owner decision before running `mcp-publisher publish`).
- **Namespace:** `io.github.saiidz/solvelang` (authenticated via GitHub OIDC / `saiidz` account).
- **Prerequisite check before publishing:**
  1. Confirm the latest Official MCP Registry `server.json` schema URL via `mcp-publisher init` at submission time (schema revisions advance frequently).
  2. Confirm whether `package.json` of `@solvelang/mcp-server` needs a `"mcpName": "io.github.saiidz/solvelang"` field for npm ownership verification (requires a v0.5.1 or v0.5.0-tagged verification publish if required by registry validation).
- **Ready `server.json` draft (do NOT publish without owner approval):**

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "io.github.saiidz/solvelang",
  "title": "SolveLang",
  "description": "Read-only MCP server for deterministic workflow (n8n) validation, Solve Graph dependency/impact analysis, and Solve Context packs.",
  "websiteUrl": "https://www.solve-lang.com/mcp/",
  "repository": {
    "url": "https://github.com/saiidz/solvelang",
    "source": "github"
  },
  "version": "0.5.0",
  "packages": [
    {
      "registryType": "npm",
      "identifier": "@solvelang/mcp-server",
      "version": "0.5.0",
      "transport": {
        "type": "stdio"
      },
      "environmentVariables": [
        {
          "name": "SOLVELANG_WORKSPACE_ROOT",
          "description": "Absolute path to the local workspace directory that read-only repository and Solve Context tools may inspect.",
          "isRequired": false,
          "isSecret": false
        }
      ]
    }
  ],
  "remotes": [
    {
      "type": "streamable-http",
      "url": "https://mcp.solve-lang.com/mcp",
      "headers": [
        {
          "name": "Authorization",
          "description": "Optional Bearer token (`Bearer slmcp_...`) from https://www.solve-lang.com/account/api-keys/ for the 60 req/min authenticated lane; omit for the 10-tool anonymous read-only tier (15 req/min).",
          "isRequired": false,
          "isSecret": true
        }
      ]
    }
  ]
}
```

- **Submission steps (on approval):**
  1. Validate `server.json` against the current schema with `mcp-publisher`.
  2. Authenticate as GitHub user `saiidz` (`mcp-publisher login github`).
  3. Run dry-run validation; confirm npm ownership requirement for `@solvelang/mcp-server`.
  4. Publish only after owner signs off on the exact payload.

---

## 2. Smithery (`smithery.ai`)

- **Current Smithery status:** `NOT CHECKED` in authenticated dashboard.
- **Listing fields (copy-paste ready):**
  - **Display name:** `SolveLang`
  - **Qualified slug target:** `@saiidz/solvelang` (or `solvelang`)
  - **Short description (<=160 chars):** `Read-only MCP server for deterministic n8n workflow validation, Solve Graph impact analysis, and coding-agent context packs (32 local tools, 10 hosted).`
  - **Homepage:** `https://www.solve-lang.com/mcp/`
  - **Repository:** `https://github.com/saiidz/solvelang`
  - **Primary transport option A — Hosted Streamable HTTP (recommended for instant cloud try):**
    - Endpoint URL: `https://mcp.solve-lang.com/mcp`
    - Auth: Optional Bearer header (`Authorization: Bearer <slmcp_token>`); anonymous tier works without credentials for 10 read-only tools (15 req/min, 4 MiB max payload). No OAuth.
  - **Primary transport option B — Local npm stdio:**
    - Command: `npx -y --package @solvelang/mcp-server@0.5.0 solvelang-mcp`
    - Optional env: `SOLVELANG_WORKSPACE_ROOT` (absolute workspace path)
  - **Example prompts (verified from `site/app/(english)/mcp/page.tsx`):**
    1. `Review this n8n workflow with SolveLang and prioritize the structural risks.`
    2. `Trace the dependent impact of these changed Solve Graph nodes.`
    3. `Find the shortest dependency path between these two Solve Graph nodes.`
  - **Tags / Categories:** `developer-tools`, `static-analysis`, `workflow`, `n8n`, `code-context`, `read-only`
- **Pre-submit checklist:**
  - [ ] Owner approves Smithery submission and picks Hosted Streamable HTTP vs npm stdio primary listing.
  - [ ] Verify Smithery inspection succeeds against `https://mcp.solve-lang.com/mcp` without OAuth discovery errors.
  - [ ] Confirm `smithery.yaml` is NOT required when registering the hosted HTTP URL directly (or add only if owner elects containerized stdio hosting).

---

## 3. Glama (`glama.ai`)

- **Current Glama status:**
  - `glama.json` is already checked into repo root (`{"$schema":"https://glama.ai/mcp/schemas/server.json","maintainers":["saiidz"]}`, `VERIFIED`).
  - Connector page `https://glama.ai/mcp/connectors/io.github.saiidz/solvelang` returns HTTP 200 (`VERIFIED` 2026-12-24).
  - Score badge `https://glama.ai/mcp/servers/saiidz/solvelang/badges/score.svg` is live in `README.md`.
  - Authenticated Glama dashboard score breakdown / inspection pass state: `NOT CHECKED`.
- **Metadata refresh checklist (owner-side on `glama.ai`):**
  - [ ] Log in as `saiidz` on `glama.ai` and verify ownership claim matches `glama.json`.
  - [ ] Confirm listed npm package version shows `0.5.0` (32 local tools) and remote endpoint lists `https://mcp.solve-lang.com/mcp` (10 anonymous tools, POST-only, no OAuth).
  - [ ] Confirm privacy/terms/support links point to `https://www.solve-lang.com/privacy-policy/`, `https://www.solve-lang.com/terms/`, and `https://www.solve-lang.com/support/`.
  - [ ] Confirm license shows `MIT` and read-only security boundary is accurately reflected.
