#!/usr/bin/env node
/**
 * Fires 20 simultaneous POST /bundles/{id}/claim requests with 20 distinct volunteer names
 * and verifies that exactly 1 wins (HTTP 200) and 19 are rejected with ALREADY_CLAIMED (HTTP 409).
 *
 * Usage: node scripts/RaceTest.mjs [baseUrl] [bundleId] [bearerToken]
 */
import crypto from "node:crypto";

const baseUrl = (process.argv[2] || process.env.API_BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
let bundleId = process.argv[3] || process.env.BUNDLE_ID || "";
const authToken = process.argv[4] || process.env.AUTH_TOKEN || "";

const headers = { "Content-Type": "application/json" };
if (authToken) {
  headers["Authorization"] = `Bearer ${authToken}`;
}

async function ensureTargetBundle() {
  if (bundleId) return bundleId;
  const res = await fetch(`${baseUrl}/bundles`);
  const list = await res.json();
  const avail = Array.isArray(list) ? list.find((b) => b.status === "AVAILABLE") : null;
  if (avail) return avail.bundleId;

  // Create a fresh donation (which automatically generates an AVAILABLE bundle)
  const createRes = await fetch(`${baseUrl}/donations`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      donorName: "RaceTest Donor",
      location: "RS Puram, Coimbatore",
      itemType: "Blankets",
      quantity: 20
    })
  });
  if (!createRes.ok) {
    throw new Error(`Failed to seed bundle via POST /donations: ${createRes.status}`);
  }
  const after = await (await fetch(`${baseUrl}/bundles`)).json();
  const fresh = Array.isArray(after) ? after.find((b) => b.status === "AVAILABLE") : null;
  if (!fresh) throw new Error("No AVAILABLE bundle found after seeding donation.");
  return fresh.bundleId;
}

async function main() {
  const targetId = await ensureTargetBundle();
  console.log(`Target Base URL : ${baseUrl}`);
  console.log(`Target Bundle ID: ${targetId}`);
  console.log("Launching 20 simultaneous claim requests...");

  const volunteers = Array.from({ length: 20 }, (_, i) => `Racer-${String(i + 1).padStart(2, "0")}`);
  const started = Date.now();

  const results = await Promise.all(
    volunteers.map(async (volunteerName) => {
      const requestToken = crypto.randomUUID();
      const res = await fetch(`${baseUrl}/bundles/${encodeURIComponent(targetId)}/claim`, {
        method: "POST",
        headers,
        body: JSON.stringify({ volunteerName, requestToken })
      });
      const text = await res.text();
      let json = {};
      try {
        json = JSON.parse(text);
      } catch (_e) {
        json = { raw: text };
      }
      return { volunteerName, status: res.status, body: json };
    })
  );

  const elapsedMs = Date.now() - started;
  const winners = results.filter((r) => r.status === 200);
  const alreadyClaimed = results.filter((r) => r.status === 409 && r.body?.code === "ALREADY_CLAIMED");
  const unexpected = results.filter((r) => r.status !== 200 && !(r.status === 409 && r.body?.code === "ALREADY_CLAIMED"));

  console.log(`\nCompleted in ${elapsedMs} ms`);
  console.log(`Winners (HTTP 200)          : ${winners.length}`);
  console.log(`ALREADY_CLAIMED (HTTP 409)  : ${alreadyClaimed.length}`);
  console.log(`Unexpected responses        : ${unexpected.length}`);

  if (winners.length > 0) {
    console.log(`Winner Name                 : ${winners[0].body?.volunteerName || winners[0].volunteerName}`);
  }
  for (const r of results) {
    const tag = r.status === 200 ? "WIN" : (r.body?.code || `HTTP_${r.status}`);
    console.log(`  ${r.volunteerName} -> HTTP ${r.status} (${tag})`);
  }

  if (winners.length !== 1 || alreadyClaimed.length !== 19 || unexpected.length !== 0) {
    console.error("\nFAIL: Expected exactly 1 winner and 19 ALREADY_CLAIMED rejections.");
    process.exit(1);
  }
  console.log("\nPASS: Atomic conditional claim guaranteed exactly 1 winner and 19 ALREADY_CLAIMED rejections.");
}

main().catch((err) => {
  console.error("RaceTest error:", err);
  process.exit(1);
});
