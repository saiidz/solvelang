export const primaryLinks = [
  { label: "Runner Minutes", href: "/services/" },
  { label: "Verification", href: "/ai-code-verification/" },
  { label: "Merge Governance", href: "/process-solution/" },
  { label: "Pricing", href: "/pricing/" },
  { label: "Docs", href: "/docs/" },
] as const;

export const toolLinks = [
  { label: "Solve Context (MCP)", href: "/mcp/" },
  { label: "Blog", href: "/blog/" },
  { label: "CI Bill Check", href: "/ci-bill-check/" },
  { label: "Repo Fix Audit", href: "/repo-fix-audit/" },
  { label: "Workflow preflight", href: "/check/" },
  { label: "Repository audit", href: "/repository-audit/" },
  { label: "Server audit", href: "/server-audit/" },
  { label: "Studio", href: "/studio/" },
  { label: "Browser preview", href: "/run/" },
  { label: "Support demo", href: "/demo/support-triage/" },
  { label: "Audit", href: "/audit/" },
  { label: "Resources", href: "/resources/" },
  { label: "Status", href: "/status/" },
  { label: "About SolveLang", href: "/about/" },
  { label: "API plans", href: "/api-pricing/" },
] as const;

export function normalizePath(pathname: string | null): string {
  const path = (pathname || "/").split(/[?#]/, 1)[0].replace(/\/+$/, "");
  return path || "/";
}

export function isCurrentLink(pathname: string | null, href: string): boolean {
  const path = normalizePath(pathname);
  const target = normalizePath(href);
  if (target === "/account/api-keys") return path === "/account" || path.startsWith("/account/");
  return path === target || (target !== "/" && path.startsWith(`${target}/`));
}
