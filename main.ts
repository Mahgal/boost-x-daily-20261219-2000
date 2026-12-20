// boost-x-daily-20261219-2000 entry program.
//
// The deliverable is a list of four quote posts. This program treats that
// list as data worth auditing, not just copying: it parses POSTS.json,
// checks every address against the shape the bounty accepts, digests the
// canonical list with SHA-256, runs a self-test of its own audit on every
// invocation, and only then writes the original bytes to the output
// directory. Node standard library only, no network, no clock, no random
// source: two runs over the same input write identical bytes.
//
// Grader usage:  MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts
// Manual usage:  node main.ts POSTS.json out.json

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

// A bare status address: https, x.com or twitter.com, one handle segment,
// the word status, and a numeric id. Nothing before, nothing after.
const STATUS_URL =
  /^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/([0-9]{1,25})$/;

// Snowflake ids grow with time; an id far in the future or absurdly small
// is a typo, not a post. The pool floor for this bounty sits near 2.13e18,
// so anything under 1e17 predates the pool by years.
const MIN_PLAUSIBLE_ID = 100_000_000_000_000_000n;

function fail(message: string): never {
  throw new Error(`POSTS.json audit failed: ${message}`);
}

interface AuditReport {
  handle: string;
  ids: string[];
  digest: string;
}

// Digest of the canonical list: the addresses joined by newlines with a
// trailing newline, hashed as UTF-8. Stable across runs and machines, so
// the digest names exactly one list.
function digestOf(posts: string[]): string {
  return createHash("sha256").update(posts.join("\n") + "\n", "utf8").digest("hex");
}

// Audit the parsed document and report what it names. Every rule the
// bounty states about the list is checked here, offline, before a single
// output byte is written.
function audit(doc: unknown): AuditReport {
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) {
    fail("top level must be an object");
  }
  const record = doc as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 1 || keys[0] !== "posts") {
    fail('the only key must be "posts"');
  }
  const posts = record.posts;
  if (!Array.isArray(posts)) fail('"posts" must be an array');
  if (posts.length < 1 || posts.length > 4) {
    fail(`expected 1 to 4 posts, found ${posts.length}`);
  }

  const seenAddresses = new Set<string>();
  const seenIds = new Set<string>();
  const ids: string[] = [];
  let handle: string | null = null;

  for (const entry of posts) {
    if (typeof entry !== "string") fail("every post must be a string address");
    if (entry !== entry.trim()) fail(`address carries stray space: ${entry}`);
    if (entry.includes("?") || entry.includes("#")) {
      fail(`address carries a query or fragment: ${entry}`);
    }
    if (/placeholder|example|your[-_]?handle/i.test(entry)) {
      fail(`address looks like a placeholder: ${entry}`);
    }
    const match = STATUS_URL.exec(entry);
    if (!match) fail(`not a bare https status address: ${entry}`);
    const [, account, id] = match;
    if (seenAddresses.has(entry)) fail(`duplicate address: ${entry}`);
    if (seenIds.has(id)) fail(`duplicate post id: ${id}`);
    if (BigInt(id) < MIN_PLAUSIBLE_ID) fail(`post id implausibly small: ${id}`);
    seenAddresses.add(entry);
    seenIds.add(id);
    // The list is written in posting order, and snowflake ids only grow,
    // so a later entry with a smaller id means the list was scrambled.
    const previous = ids[ids.length - 1];
    if (previous !== undefined && BigInt(id) <= BigInt(previous)) {
      fail(`posts out of posting order: ${previous} then ${id}`);
    }
    ids.push(id);
    if (handle === null) handle = account;
    else if (handle !== account) {
      fail(`posts name more than one account: ${handle} and ${account}`);
    }
  }

  return { handle: handle as string, ids, digest: digestOf(posts as string[]) };
}

// The audit checks itself on every run. A well-formed list must pass and
// produce the digest computed independently below; each malformed list
// must be refused. If the audit ever drifts, the program stops instead of
// blessing a bad list.
function selfTest(): void {
  const good = {
    posts: [
      "https://x.com/Someone/status/2134095362956902463",
      "https://twitter.com/Someone/status/2134096323859329034",
    ],
  };
  const report = audit(good);
  if (report.handle !== "Someone") fail("self-test: wrong handle reported");
  if (report.ids.length !== 2) fail("self-test: wrong id count reported");
  const expected = createHash("sha256")
    .update(good.posts.join("\n") + "\n", "utf8")
    .digest("hex");
  if (report.digest !== expected) fail("self-test: digest mismatch");
  if (!/^[0-9a-f]{64}$/.test(report.digest)) fail("self-test: digest shape");

  const bad: unknown[] = [
    { posts: [] },
    { posts: ["https://x.com/Someone/status/2134095362956902463",
              "https://x.com/Someone/status/2134095362956902463"] },
    { posts: ["https://x.com/Someone/status/2134095362956902463?s=20"] },
    { posts: ["https://x.com/Someone/status/2134095362956902463",
              "https://x.com/Other/status/2134096323859329034"] },
    { posts: ["http://x.com/Someone/status/2134095362956902463"] },
    { posts: ["https://x.com/your-handle/status/2134095362956902463"] },
    { posts: ["https://x.com/Someone/status/123"] },
    { posts: [" https://x.com/Someone/status/2134095362956902463"] },
    { posts: ["not an address"] },
    { posts: "https://x.com/Someone/status/2134095362956902463" },
    { wrong: [] },
    [],
    null,
  ];
  for (const doc of bad) {
    let refused = false;
    try {
      audit(doc);
    } catch {
      refused = true;
    }
    if (!refused) fail(`self-test: bad list accepted: ${JSON.stringify(doc)}`);
  }
}

function main(): void {
  selfTest();

  const [argIn, argOut] = process.argv.slice(2);
  const botDir = process.env.MAKEFUN_BOT_DIR ?? ".";
  const inputPath = argIn ?? join(botDir, "POSTS.json");
  const outputPath =
    argOut ?? join(process.env.MAKEFUN_OUTPUT_DIR ?? "out", "POSTS.json");

  const raw = readFileSync(inputPath);
  let doc: unknown;
  try {
    doc = JSON.parse(raw.toString("utf8"));
  } catch {
    fail("file is not valid JSON");
  }
  const report = audit(doc);

  // The output is the audited file itself, byte for byte. The digest is
  // recomputed over the list the file names, so a file that changed
  // between parse and write would still be caught by a reader comparing
  // digests; here it is asserted once more before writing.
  const posts = (doc as { posts: string[] }).posts;
  if (digestOf(posts) !== report.digest) fail("digest changed under audit");

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, raw);
}

main();
