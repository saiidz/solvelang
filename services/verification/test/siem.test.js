// QA pins for Slice 3 item 2 (SIEM delivery): deliveries are
// HMAC-SHA256 signed over the exact body sent, failures are retried
// a bounded number of times, success stops retrying, and an
// unconfigured deliverer is a no-op that reports itself skipped.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { createSiemDeliverer, signSiemBody } from "../src/siem.js";

test("signing matches an independent HMAC computation", () => {
  const body = JSON.stringify({ type: "verification.run", n: 1 });
  const expected =
    "sha256=" + createHmac("sha256", "s3cret").update(body).digest("hex");
  assert.equal(signSiemBody("s3cret", body), expected);
});

test("delivery: signed POST, retries then succeeds", async () => {
  const seen = [];
  let failuresLeft = 2;
  const deliverer = createSiemDeliverer({
    url: "https://siem.example/hook",
    secret: "s3cret",
    sleep: async () => {},
    fetchImpl: async (url, init) => {
      seen.push({ url, init });
      if (failuresLeft > 0) {
        failuresLeft -= 1;
        return { ok: false, status: 503 };
      }
      return { ok: true, status: 200 };
    },
  });
  const result = await deliverer.deliver({ type: "verification.run", n: 7 });
  assert.deepEqual(result, { ok: true, attempts: 3 });
  assert.equal(seen.length, 3);
  const body = seen[0].init.body;
  assert.equal(
    seen[0].init.headers["x-solvelang-signature"],
    signSiemBody("s3cret", body)
  );
  assert.equal(JSON.parse(body).n, 7);
});

test("delivery: bounded attempts, failure reported not thrown", async () => {
  let calls = 0;
  const deliverer = createSiemDeliverer({
    url: "https://siem.example/hook",
    secret: "",
    sleep: async () => {},
    maxAttempts: 3,
    fetchImpl: async () => {
      calls += 1;
      throw new Error("network down");
    },
  });
  const result = await deliverer.deliver({ type: "verification.run" });
  assert.deepEqual(result, { ok: false, attempts: 3 });
  assert.equal(calls, 3);
});

test("delivery: no URL configured is a skipped no-op", async () => {
  const deliverer = createSiemDeliverer({ url: "" });
  assert.equal(deliverer.enabled, false);
  assert.deepEqual(await deliverer.deliver({ type: "x" }), {
    ok: false,
    skipped: true,
    attempts: 0,
  });
});
