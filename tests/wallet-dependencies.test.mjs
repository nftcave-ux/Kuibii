import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const manifest = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

test("wallet dependencies stay on the tested RainbowKit-compatible versions", () => {
  assert.equal(manifest.dependencies.wagmi, "2.19.5");
  assert.equal(manifest.dependencies.viem, "2.45.3");
});

test("Viem entry points resolve without an uninstalled optional payment dependency", async () => {
  const { createPublicClient, http } = await import("viem");
  const { fuse } = await import("viem/chains");
  assert.equal(fuse.id, 122);
  const client = createPublicClient({ chain: fuse, transport: http() });
  assert.equal(client.chain.id, 122);
  assert.equal(client.transport.type, "http");
});