import type { Metadata } from "next";
import Link from "next/link";
import { alternatesForRoute } from "../../i18n/seo";

export const metadata: Metadata = {
  openGraph: { siteName: "SolveLang", type: "website", url: "https://www.solve-lang.com/mcp/", images: [{ url: "/solvelang-social-preview.png", width: 1200, height: 630, alt: "SolveLang — Understand first. Automate second." }] },
  title: "SolveLang MCP for ChatGPT and Codex",
  description: "Connect to SolveLang MCP: the hosted remote endpoint (10 read-only tools, bearer token, no OAuth) or the full local package — setup instructions for Muse, Codex, ChatGPT, Cursor and VS Code.",
  alternates: alternatesForRoute("mcp"),
};

const code = "rounded bg-canvas px-1.5 py-0.5 font-mono text-[0.9em] text-ink";
const pre = "overflow-x-auto rounded-xl bg-canvas p-4 font-mono text-sm leading-6 text-ink";

const tools = [
  ["Analyze n8n workflows", "Inspect raw n8n workflow JSON for deterministic structural findings without executing the workflow."],
  ["Generate preflight reports", "Produce Markdown or JSON reports from the same bounded in-memory workflow analysis."],
  ["Explore Solve Graphs", "Find nodes, search, traverse dependencies and dependents, compute change impact, and find bounded shortest paths."],
  ["Explain capabilities", "Report the active remote limits and the operations that are intentionally unavailable."],
] as const;

export default function McpPage() {
  return (
    <main className="min-h-screen bg-panel text-ink">
      <article className="mx-auto max-w-4xl px-6 py-16 sm:py-20">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">Developer tools</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">SolveLang MCP for ChatGPT and Codex</h1>
        <p className="mt-6 max-w-3xl text-lg leading-8 text-muted">SolveLang exposes deterministic, read-only workflow and Solve Graph analysis through a bounded remote MCP service. The public plugin is designed for analysis and explanation, not workflow execution or repository mutation.</p>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold">Two ways to connect</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div className="rounded-2xl border border-line p-6">
              <h3 className="text-xl font-semibold">Remote hosted endpoint</h3>
              <p className="mt-3 leading-7 text-muted">10 read-only tools over HTTPS, for clients that cannot run a local process — cloud agents, server-side connectors, ChatGPT. Needs a bearer token you generate in your own account (below). No local install, no workspace access: the tools analyze the JSON you send in each request.</p>
              <p className="mt-3 leading-7 text-body"><a className="font-semibold text-accent underline" href="#remote-setup">Remote setup</a></p>
            </div>
            <div className="rounded-2xl border border-line p-6">
              <h3 className="text-xl font-semibold">Local stdio package</h3>
              <p className="mt-3 leading-7 text-muted">The full tool set, running on your own machine against your workspace. No token and no SolveLang account needed — the server reads only the workspace you point it at. Best for coding agents (Claude Code, Codex, Cursor) working in a real repository.</p>
              <p className="mt-3 leading-7 text-body"><a className="font-semibold text-accent underline" href="#local-setup">Local setup</a></p>
            </div>
          </div>
        </section>

        <section className="mt-12 grid gap-5 sm:grid-cols-2">
          {tools.map(([title, body]) => (
            <div key={title} className="rounded-2xl border border-line p-6">
              <h2 className="text-xl font-semibold">{title}</h2>
              <p className="mt-3 leading-7 text-muted">{body}</p>
            </div>
          ))}
        </section>

        <section className="mt-12" id="remote-setup">
          <h2 className="text-2xl font-semibold">Connect to the remote endpoint</h2>
          <div className="mt-4 space-y-4 leading-7 text-body">
            <p>The endpoint is <code className={code}>https://mcp.solve-lang.com/mcp</code> — Streamable HTTP, <strong>POST only</strong>, stateless. Every request carries your bearer token as an <code className={code}>Authorization: Bearer &lt;token&gt;</code> header.</p>
            <p><strong>There is no OAuth flow on this endpoint.</strong> OAuth login commands — for example <code className={code}>muse mcp login</code> — do not apply and fail with a “does not advertise MCP OAuth protected-resource metadata” error. That error is expected; use the bearer setup for your client below instead.</p>
          </div>

          <h3 className="mt-8 text-xl font-semibold">Get a token</h3>
          <div className="mt-3 space-y-4 leading-7 text-body">
            <p>Generate your own token — no email, no waiting: sign in to your SolveLang account, open <a className="font-semibold text-accent underline" href="https://www.solve-lang.com/account/api-keys/">Account → API keys</a>, and create one in the <strong>MCP tokens</strong> section. Any signed-in account can create a token (up to 5 active at once), and you can revoke it from the same page at any time. The token (it starts with <code className={code}>slmcp_</code>) is shown <strong>once</strong>, at creation — copy it then. Keep it in an environment variable (<code className={code}>SOLVELANG_TOKEN</code> in the examples below) rather than hard-coding it into a config file. Account API keys from the API plans (the <code className={code}>sl_…</code> keys) do <strong>not</strong> authenticate this endpoint — only the MCP tokens from that section do. If you cannot sign in, write to <a className="font-semibold text-accent underline" href="mailto:hello@solve-lang.com">hello@solve-lang.com</a> for help.</p>
          </div>

          <h3 className="mt-8 text-xl font-semibold">Client setup</h3>
          <div className="mt-3 space-y-8 leading-7 text-body">
            <div>
              <p><strong>Muse.</strong> Set the token once — Windows:</p>
              <pre className={pre}><code>{`setx SOLVELANG_TOKEN "your-token-here"`}</code></pre>
              <p className="mt-3">macOS or Linux:</p>
              <pre className={pre}><code>{`export SOLVELANG_TOKEN="your-token-here"`}</code></pre>
              <p className="mt-3">Then register the server (open a new terminal first on Windows, so the variable is visible), and make a first call to <code className={code}>solvelang_capabilities</code> to confirm the connection:</p>
              <pre className={pre}><code>{`muse mcp add solvelang --url https://mcp.solve-lang.com/mcp --bearer-token-env-var SOLVELANG_TOKEN --user`}</code></pre>
            </div>
            <div>
              <p><strong>Codex.</strong> In <code className={code}>~/.codex/config.toml</code>, with <code className={code}>SOLVELANG_TOKEN</code> set in the environment:</p>
              <pre className={pre}><code>{`[mcp_servers.solvelang]
url = "https://mcp.solve-lang.com/mcp"
bearer_token_env_var = "SOLVELANG_TOKEN"`}</code></pre>
            </div>
            <div>
              <p><strong>ChatGPT.</strong> Create a custom connector (Settings → Connectors → Create, developer mode): name it SolveLang, set the server URL to <code className={code}>https://mcp.solve-lang.com/mcp</code>, choose API-key authentication and paste the token you generated. If a client offers only an OAuth sign-in flow, it cannot connect to this endpoint — there is no OAuth here by design.</p>
            </div>
            <div>
              <p><strong>Cursor / VS Code.</strong> In the MCP config (<code className={code}>mcp.json</code>; VS Code calls the top-level key <code className={code}>servers</code> instead of <code className={code}>mcpServers</code>):</p>
              <pre className={pre}><code>{`{
  "mcpServers": {
    "solvelang": {
      "url": "https://mcp.solve-lang.com/mcp",
      "headers": { "Authorization": "Bearer \${env:SOLVELANG_TOKEN}" }
    }
  }
}`}</code></pre>
            </div>
          </div>
        </section>

        <section className="mt-12" id="local-setup">
          <h2 className="text-2xl font-semibold">Run it locally instead</h2>
          <div className="mt-4 space-y-4 leading-7 text-body">
            <p>The published package (Node.js 20+) runs over stdio with the full tool set — no token, no account:</p>
            <pre className={pre}><code>{`npx -y --package @solvelang/mcp-server@0.5.0 solvelang-mcp`}</code></pre>
            <p>Point it at your repository with <code className={code}>SOLVELANG_WORKSPACE_ROOT</code>. A typical client config:</p>
            <pre className={pre}><code>{`{
  "mcpServers": {
    "solvelang": {
      "command": "npx",
      "args": ["-y", "--package", "@solvelang/mcp-server@0.5.0", "solvelang-mcp"],
      "env": { "SOLVELANG_WORKSPACE_ROOT": "/absolute/path/to/workspace" }
    }
  }
}`}</code></pre>
            <p>Plugin installs for Claude Code and Codex, manual registrations, and running from current repository source are covered on the <Link className="font-semibold text-accent underline" href="/mcp-setup/">MCP setup page</Link>. Call <code className={code}>solvelang_capabilities</code> after connecting to see the exact tools your install exposes.</p>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold">Limits</h2>
          <ul className="mt-4 list-disc space-y-2 pl-6 leading-7 text-body">
            <li>Remote requests are capped at 4 MiB per request.</li>
            <li>Remote calls are rate-limited to 60 requests per minute per address.</li>
            <li>Both surfaces are read-only analysis — the boundary below applies in full.</li>
          </ul>
        </section>

        <section className="mt-12 rounded-2xl bg-canvas p-7">
          <h2 className="text-2xl font-semibold">Safety and privacy boundary</h2>
          <ul className="mt-4 list-disc space-y-2 pl-6 leading-7 text-body">
            <li>Remote tools accept only raw JSON supplied for the requested analysis.</li>
            <li>They do not read local workspace paths, execute workflows, spawn subprocesses, write files or repositories, or call external providers.</li>
            <li>Raw workflow and graph JSON is not intentionally logged or persisted by the MCP application.</li>
            <li>Do not submit passwords, access tokens, credential values, or unrelated personal information.</li>
            <li>Requests are bounded by size and graph traversal limits and production ingress is expected to enforce rate and abuse controls.</li>
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-semibold">Useful prompts</h2>
          <div className="mt-4 space-y-3 text-body">
            <p className="rounded-xl border border-line p-4">Review this n8n workflow with SolveLang and prioritize the structural risks.</p>
            <p className="rounded-xl border border-line p-4">Trace the dependent impact of these changed Solve Graph nodes.</p>
            <p className="rounded-xl border border-line p-4">Find the shortest dependency path between these two Solve Graph nodes.</p>
          </div>
        </section>

        <div className="mt-12 flex flex-wrap gap-4 text-sm font-semibold">
          <Link className="text-accent underline" href="/privacy-policy/">Privacy policy</Link>
          <Link className="text-accent underline" href="/terms/">Terms of Use</Link>
          <Link className="text-accent underline" href="/support/">Support</Link>
          <a className="text-accent underline" href="https://github.com/saiidz/solvelang">Source code</a>
        </div>

        <div className="mt-8">
          <a href="https://serverdex.io/server/io-github-saiidz-solvelang?utm_source=badge"><img src="https://serverdex.io/brand/badge.svg" alt="SolveLang — listed on Serverdex" width="123" height="40" loading="lazy" /></a>
        </div>
      </article>
    </main>
  );
}
