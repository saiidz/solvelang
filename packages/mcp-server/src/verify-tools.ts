import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { verifyLocalChange } from "./verify-change.js";

function textResult(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

const verifyChangeInputSchema = z.object({
  path: z
    .string()
    .min(1)
    .max(4_096)
    .optional()
    .describe(
      "Workspace-relative path to the git repository to grade (default \".\" — the workspace root). The repository root is graded, even when a subdirectory is given."
    ),
  baseRef: z
    .string()
    .min(1)
    .max(256)
    .optional()
    .describe(
      "Git ref the working tree is graded against (default \"HEAD\": staged, unstaged and untracked work). Name a base branch or commit to grade a committed change set before pushing it."
    ),
  includeUntracked: z
    .boolean()
    .default(true)
    .describe("Include untracked files as added changes (default true). Ignored files are never included."),
  title: z
    .string()
    .min(1)
    .max(512)
    .optional()
    .describe("Optional title recorded on the receipt instead of the generated local-change-set title."),
});

export function registerVerifyTools(server: McpServer): void {
  server.registerTool(
    "solvelang_verify_change",
    {
      title: "Verify this change (local Verification grading)",
      description:
        "Grade a local change set before pushing, with the same grader the SolveLang Verification service runs server-side: the PR Gate runs report-only on the tree, the Change Impact Receipt is built by the shared receipt builder, and the verdict (blocking, annotations, summary) comes from the shared verdict layer. Returns the graded receipt for the working tree against a base ref — findings labeled verified / failed / unverified with provenance, exactly as the service would post them on a pull request for the same tree. Read-only: git and file reads only, gate artifacts in a temp directory, no repository code is executed and nothing is posted anywhere. The repo's .github/solvelang-verification.json is read at the base ref, so a change cannot weaken its own gate; CI and review evidence are honestly recorded as absent (nothing has run on an unpushed change).",
      inputSchema: verifyChangeInputSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (input) => textResult(await verifyLocalChange(input))
  );
}
