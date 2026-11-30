import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

interface JsonRpcMessage {
  id?: number;
  result?: {
    instructions?: string;
    tools?: Array<{
      name: string;
      description?: string;
      inputSchema?: { properties?: Record<string, { description?: string }> };
    }>;
  };
}

async function probeServer(workspace: string): Promise<{ instructions: string; tools: NonNullable<JsonRpcMessage["result"]>["tools"] }> {
  const serverPath = fileURLToPath(new URL("../src/index.js", import.meta.url));
  const child: ChildProcess = spawn(process.execPath, [serverPath], {
    env: { ...process.env, SOLVELANG_WORKSPACE_ROOT: workspace },
    stdio: ["pipe", "pipe", "pipe"],
  });
  try {
    const messages: JsonRpcMessage[] = [];
    let buffer = "";
    child.stdout!.setEncoding("utf8");
    child.stdout!.on("data", (chunk: string) => {
      buffer += chunk;
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line) messages.push(JSON.parse(line) as JsonRpcMessage);
        newline = buffer.indexOf("\n");
      }
    });
    const send = (message: unknown) => child.stdin!.write(`${JSON.stringify(message)}\n`);
    send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "schema-descriptions-test", version: "1.0" } } });
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const init = messages.find((message) => message.id === 1);
      const list = messages.find((message) => message.id === 2);
      if (init?.result && list?.result?.tools) {
        return { instructions: init.result.instructions ?? "", tools: list.result.tools };
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error("Timed out waiting for initialize/tools-list responses.");
  } finally {
    child.kill("SIGTERM");
  }
}

test("every MCP tool parameter carries a description and flagship tools carry examples", async () => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "solve-schema-descriptions-"));
  try {
    const { instructions, tools } = await probeServer(workspace);
    assert.ok(tools && tools.length >= 32, `expected at least 32 tools, got ${tools?.length ?? 0}`);
    for (const tool of tools) {
      assert.ok(tool.description && tool.description.trim().length > 0, `${tool.name} has no description`);
      const properties = tool.inputSchema?.properties ?? {};
      for (const [name, schema] of Object.entries(properties)) {
        assert.ok(schema.description && schema.description.trim().length > 0, `${tool.name}.${name} has no parameter description`);
      }
    }
    const withExamples = tools.filter((tool) => (tool.description ?? "").includes("Example:"));
    assert.ok(withExamples.length >= 3, `expected at least 3 tools with usage examples, got ${withExamples.length}`);
    assert.ok(instructions.length >= 600, `server instructions shrank to ${instructions.length} chars`);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});
