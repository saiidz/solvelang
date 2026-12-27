// Live public read for Change Impact Receipts: fetch a public pull
// request's read-only facts from the GitHub REST API (unauthenticated —
// public repositories only; GitHub rate-limits anonymous reads) and map
// them onto the receipt input the pure builder consumes.
//
// Provenance discipline matches the builder: the source string records
// exactly how the facts were read, readAt is stamped once for the whole
// read, and any leg that cannot be read becomes a ReceiptRouteFailure —
// the builder labels it failed and never upgrades a missing leg to
// verified-empty evidence. Required legs (PR, files) throw instead:
// without them there is no receipt to grade. No token is ever sent or
// requested; private repositories stay on the paste path.

import type { ChangeImpactReceiptInput, ReceiptRouteFailure } from "./receipt";

const API = "https://api.github.com";

export type PullRequestRef = { owner: string; repo: string; number: number };

export function parsePullRequestRef(text: string): PullRequestRef | null {
  const trimmed = text.trim();
  const urlMatch = trimmed.match(/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)/);
  if (urlMatch) return { owner: urlMatch[1], repo: urlMatch[2], number: Number(urlMatch[3]) };
  const shorthand = trimmed.match(/^([\w.-]+)\/([\w.-]+)#(\d+)$/);
  if (shorthand) return { owner: shorthand[1], repo: shorthand[2], number: Number(shorthand[3]) };
  return null;
}

// Minimal structural views of the REST payloads — only fields the
// receipt reads, so unknown/extra API fields never leak into evidence.
export type GitHubPullRequestJson = {
  number: number;
  title: string;
  html_url: string;
  state: string;
  draft: boolean;
  user?: { login?: string } | null;
  created_at: string;
  updated_at: string;
  head?: { sha?: string; ref?: string } | null;
  base?: { sha?: string; ref?: string } | null;
  mergeable: boolean | null;
  mergeable_state: string;
  changed_files: number;
  additions: number;
  deletions: number;
  commits: number;
};

export type GitHubFileJson = { filename: string; status: string; additions: number; deletions: number };
export type GitHubCheckRunJson = { name: string; status: string; conclusion: string | null };
export type GitHubReviewJson = { user?: { login?: string } | null; state: string };
export type GitHubCompareJson = { status: string; ahead_by: number; behind_by: number };

export type GitHubReceiptParts = {
  ref: PullRequestRef;
  pr: GitHubPullRequestJson;
  files: GitHubFileJson[];
  checkRuns: GitHubCheckRunJson[] | null;
  reviews: GitHubReviewJson[] | null;
  compare: GitHubCompareJson | null;
  failures: ReceiptRouteFailure[];
  readAt: string;
};

export function mapGitHubReceiptInput(parts: GitHubReceiptParts): ChangeImpactReceiptInput {
  const { pr } = parts;
  return {
    pr: {
      owner: parts.ref.owner,
      repo: parts.ref.repo,
      number: pr.number,
      title: pr.title,
      url: pr.html_url,
      state: pr.state,
      draft: pr.draft,
      author: pr.user?.login ?? "unknown",
      createdAt: pr.created_at,
      updatedAt: pr.updated_at,
      headSha: pr.head?.sha ?? "",
      headRef: pr.head?.ref ?? "",
      baseRef: pr.base?.ref ?? "",
      baseSha: pr.base?.sha ?? "",
      mergeable: pr.mergeable,
      mergeableState: pr.mergeable_state,
      changedFiles: pr.changed_files,
      additions: pr.additions,
      deletions: pr.deletions,
      commits: pr.commits,
    },
    files: parts.files.map((file) => ({
      filename: file.filename,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
    })),
    checkRuns: (parts.checkRuns ?? []).map((run) => ({
      name: run.name,
      status: run.status,
      conclusion: run.conclusion,
    })),
    reviews: (parts.reviews ?? []).map((review) => ({
      author: review.user?.login ?? "unknown",
      state: review.state,
    })),
    compare: parts.compare
      ? { status: parts.compare.status, aheadBy: parts.compare.ahead_by, behindBy: parts.compare.behind_by }
      : null,
    prGate: {
      status: "not-run",
      reason: "No PR Gate result was supplied with this live public read.",
      provenance: "Live GitHub REST read; gate evidence is never inferred from public records.",
    },
    routeFailures: parts.failures,
    readAt: parts.readAt,
    source: "GitHub REST API (api.github.com), unauthenticated public read from your browser (no token sent)",
  };
}

type FetchResponseLike = { ok: boolean; status: number; json: () => Promise<unknown> };
export type ReceiptFetchImpl = (url: string) => Promise<FetchResponseLike>;

async function getJson(fetchImpl: ReceiptFetchImpl, url: string): Promise<unknown> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response.json();
}

export async function fetchReceiptInput(
  ref: PullRequestRef,
  deps: { fetchImpl?: ReceiptFetchImpl; now?: () => string } = {},
): Promise<ChangeImpactReceiptInput> {
  const fetchImpl: ReceiptFetchImpl =
    deps.fetchImpl ?? ((url) => fetch(url, { headers: { Accept: "application/vnd.github+json" } }));
  const readAt = (deps.now ?? (() => new Date().toISOString()))();
  const repoBase = `${API}/repos/${ref.owner}/${ref.repo}/pulls/${ref.number}`;

  const pr = (await getJson(fetchImpl, repoBase)) as GitHubPullRequestJson;

  // Files leg (required): page through the files endpoint (the API caps
  // this list at 300 entries). A truncated list is disclosed as a failed
  // route, never silently treated as the complete diff.
  const failures: ReceiptRouteFailure[] = [];
  const files: GitHubFileJson[] = [];
  for (let page = 1; page <= 3; page += 1) {
    const batch = (await getJson(fetchImpl, `${repoBase}/files?per_page=100&page=${page}`)) as GitHubFileJson[];
    files.push(...batch);
    if (batch.length < 100) break;
  }
  if (files.length < pr.changed_files) {
    failures.push({
      route: "files",
      error: `The files endpoint returned ${files.length} of ${pr.changed_files} changed file(s) (API list cap); the diff in this receipt is partial.`,
    });
  }

  const leg = async <T,>(route: string, url: string, map: (json: never) => T): Promise<T | null> => {
    try {
      return map((await getJson(fetchImpl, url)) as never);
    } catch (caught) {
      failures.push({ route, error: caught instanceof Error ? caught.message : "read failed" });
      return null;
    }
  };

  const headSha = pr.head?.sha ?? "";
  const baseRef = pr.base?.ref ?? "";
  const [checkRuns, reviews, compare] = await Promise.all([
    leg<GitHubCheckRunJson[]>("check-runs", `${API}/repos/${ref.owner}/${ref.repo}/commits/${headSha}/check-runs`, (json: { check_runs?: GitHubCheckRunJson[] }) => json.check_runs ?? []),
    leg<GitHubReviewJson[]>("reviews", `${repoBase}/reviews`, (json: GitHubReviewJson[]) => json),
    leg<GitHubCompareJson>("compare", `${API}/repos/${ref.owner}/${ref.repo}/compare/${baseRef}...${headSha}`, (json: GitHubCompareJson) => json),
  ]);

  return mapGitHubReceiptInput({ ref, pr, files, checkRuns, reviews, compare, failures, readAt });
}
