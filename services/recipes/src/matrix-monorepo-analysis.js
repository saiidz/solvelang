// Matrix monorepo analysis executor — Recipes Stage 5.
//
// Deterministic only: no model calls. This is an ANALYSIS recipe:
// it never changes code and never opens a PR, in either mode. Its
// artifact is the graded receipt itself — a per-package CI matrix
// computed from the repo tree at the base SHA:
//
//   - Every package.json outside node_modules marks a package
//     (its directory is the package root). For each package the
//     matrix records: name (from package.json), path, whether a
//     test command exists (scripts.test or test files present),
//     and the source-file count under the package directory.
//   - Findings: one verified finding per well-formed package, one
//     unverified finding per package.json that cannot be read or
//     parsed, and — when no package exists at all — one
//     unverified finding and a failure conclusion (the analysis
//     found nothing to analyze is a failed analysis, never a
//     silent success). A final verified summary finding carries
//     the full matrix as compact JSON: the run's artifact.
//
// Options (config entry options):
//   includePrefixes   only paths under these prefixes (default: all)
//   excludePrefixes   skip paths under these prefixes
//                     (default: ["node_modules/", ".git/"])
// (mode is accepted for config symmetry and ignored: analysis
// only, stated in the summary finding of every run.)

const TEST_FILE = /\.(test|spec)\.[a-z]+$/;

function isTestPath(path) {
  return TEST_FILE.test(path) || path.includes("/tests/") || path.includes("/__tests__/");
}

export function buildMatrix(packages) {
  return {
    packages: packages.map((pkg) => ({
      name: pkg.name,
      path: pkg.path,
      test: pkg.hasTest,
      sourceFiles: pkg.sourceFiles,
    })),
  };
}

// createMatrixMonorepoAnalysisExecutor({ source }) — the source
// surface is the shared recipes GitHub client (listBlobPaths +
// getFileTextAtRef). No dispatch surface exists for this recipe.
export function createMatrixMonorepoAnalysisExecutor({ source } = {}) {
  return async function executeMatrixMonorepoAnalysis({
    definition,
    repo,
    trigger,
    baseSha,
    options = {},
  }) {
    const [owner, name] = String(repo).split("/");
    const tree = await source.listBlobPaths(owner, name, baseSha);
    const include = Array.isArray(options.includePrefixes) && options.includePrefixes.length > 0
      ? options.includePrefixes
      : null;
    const exclude = Array.isArray(options.excludePrefixes) && options.excludePrefixes.length > 0
      ? options.excludePrefixes
      : ["node_modules/", ".git/"];
    const inScope = (path) =>
      (!include || include.some((prefix) => path.startsWith(prefix))) &&
      !exclude.some((prefix) => path.startsWith(prefix)) &&
      !path.includes("/node_modules/");
    const scoped = tree.filter(inScope);

    const packageJsonPaths = scoped.filter(
      (path) => path === "package.json" || path.endsWith("/package.json")
    );

    const findings = [];
    const packages = [];
    for (const pkgJsonPath of packageJsonPaths.sort()) {
      const dir = pkgJsonPath === "package.json" ? "" : pkgJsonPath.slice(0, -"/package.json".length);
      const text = await source.getFileTextAtRef(owner, name, pkgJsonPath, baseSha);
      let parsed = null;
      try {
        parsed = text === null ? null : JSON.parse(text);
      } catch {
        parsed = null;
      }
      if (!parsed || typeof parsed !== "object") {
        findings.push({
          label: "unverified",
          text: `matrix-monorepo-analysis: ${pkgJsonPath} could not be read or parsed as JSON, so its package is not in the matrix.`,
        });
        continue;
      }
      const prefix = dir === "" ? "" : `${dir}/`;
      const own = scoped.filter((path) => path.startsWith(prefix) && path !== pkgJsonPath);
      const sourceFiles = own.filter(
        (path) => /\.(js|mjs|cjs|ts|tsx|jsx)$/.test(path) && !isTestPath(path)
      ).length;
      const hasTestFiles = own.some(isTestPath);
      const hasTestScript = typeof parsed.scripts?.test === "string" && parsed.scripts.test !== "";
      const pkg = {
        name: typeof parsed.name === "string" && parsed.name ? parsed.name : dir || "root",
        path: dir === "" ? "." : dir,
        hasTest: hasTestScript || hasTestFiles,
        sourceFiles,
      };
      packages.push(pkg);
      findings.push({
        label: "verified",
        evidence: true,
        text: `matrix-monorepo-analysis: package ${pkg.name} at ${pkg.path} — ${sourceFiles} source file(s), test ${pkg.hasTest ? "present" : "absent"}.`,
      });
    }

    if (packageJsonPaths.length === 0) {
      findings.push({
        label: "unverified",
        text: "matrix-monorepo-analysis: no package.json found in scope, so no monorepo matrix could be built.",
      });
    }
    if (packages.length === 0) {
      return { conclusion: "failure", findings };
    }

    const matrix = buildMatrix(packages);
    findings.push({
      label: "verified",
      evidence: true,
      text: `matrix-monorepo-analysis: CI matrix for ${packages.length} package(s): ${JSON.stringify(matrix)} (analysis only — this recipe proposes no changes).`,
    });
    return { conclusion: "success", findings };
  };
}
