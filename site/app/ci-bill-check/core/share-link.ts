// Shareable result links and the embed snippet for the CI Bill Check.
// Pure helpers: the tool page, the embed page and the tests all use
// these, so the URL shapes live in exactly one place.

export interface RepoSlug {
  owner: string;
  repo: string;
}

export const CI_BILL_CHECK_URL = "https://www.solve-lang.com/ci-bill-check/";
export const CI_BILL_CHECK_EMBED_URL = "https://www.solve-lang.com/embed/ci-bill-check/";

export function parseRepoSlug(input: string): RepoSlug | null {
  const parts = input
    .trim()
    .replace(/^https?:\/\/github\.com\//, "")
    .replace(/\/$/, "")
    .split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return { owner: parts[0], repo: parts[1].replace(/\.git$/, "") };
}

export function parseRepoParam(search: string): RepoSlug | null {
  const value = new URLSearchParams(search).get("repo");
  return value ? parseRepoSlug(value) : null;
}

export function buildResultUrl(repo: string): string {
  return `${CI_BILL_CHECK_URL}?repo=${encodeURIComponent(repo)}`;
}

export function buildEmbedSnippet(repo?: string): string {
  const src = repo
    ? `${CI_BILL_CHECK_EMBED_URL}?repo=${encodeURIComponent(repo)}`
    : CI_BILL_CHECK_EMBED_URL;
  return `<iframe src="${src}" width="100%" height="640" style="border:1px solid #e5e7eb;border-radius:16px" loading="lazy" title="SolveLang CI Bill Check"></iframe>`;
}
