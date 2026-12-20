// Offline audit for the boost-x entry.
//
// The entry is a short list of quote posts on X, recorded in POSTS.json.
// This program never touches the network. It reads that file, checks the
// shape the bounty asks for, runs a small self-test, and prints one
// deterministic summary that anyone can reproduce from the repository.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The account whose posts this entry names. Every URL in POSTS.json must
// belong to this handle, so a stray link to somebody else fails loudly.
const HANDLE = "Borjigin_Mahgal";

// The bounty accepts between one and four posts, each answering a
// different pool post. Fewer would waste the entry; more is refused.
const MIN_POSTS = 1;
const MAX_POSTS = 4;

// A post URL is exactly https://x.com/<handle>/status/<numeric id>.
// Query strings, fragments, trailing paths, and other hosts are rejected
// so the recorded list stays canonical and easy to eyeball.
const POST_PATTERN = new RegExp(
  `^https://x\\.com/${HANDLE}/status/([0-9]+)$`,
);

type AuditResult = {
  ok: boolean;
  problems: string[];
  ids: bigint[];
};

// Pull the raw list out of the parsed JSON. Two shapes are accepted: a
// bare array of URL strings, or an object with a "posts" array. Anything
// else is reported as a problem instead of throwing, so one run lists
// every defect it can find rather than stopping at the first.
function extractPosts(parsed: unknown, problems: string[]): string[] {
  if (Array.isArray(parsed)) {
    return parsed.map((entry) => String(entry));
  }
  if (parsed !== null && typeof parsed === "object") {
    const posts = (parsed as { posts?: unknown }).posts;
    if (Array.isArray(posts)) {
      return posts.map((entry) => String(entry));
    }
    problems.push('POSTS.json object has no "posts" array');
    return [];
  }
  problems.push("POSTS.json is neither an array nor an object");
  return [];
}

// Audit a list of candidate URLs. The checks, in order: the count sits
// inside the allowed range, every entry matches the canonical pattern,
// no URL repeats, and the numeric ids ascend strictly, which also proves
// the posts were recorded in the order they were made.
function audit(posts: string[]): AuditResult {
  const problems: string[] = [];
  const ids: bigint[] = [];

  if (posts.length < MIN_POSTS || posts.length > MAX_POSTS) {
    problems.push(
      `expected ${MIN_POSTS}-${MAX_POSTS} posts, found ${posts.length}`,
    );
  }

  const seen = new Set<string>();
  for (const post of posts) {
    const match = POST_PATTERN.exec(post);
    if (match === null) {
      problems.push(`not a canonical ${HANDLE} post URL: ${post}`);
      continue;
    }
    if (seen.has(post)) {
      problems.push(`duplicate post URL: ${post}`);
      continue;
    }
    seen.add(post);
    // Ids are long enough that floating point would lose the low digits,
    // so they are compared as bigints from the start.
    ids.push(BigInt(match[1]));
  }

  for (let i = 1; i < ids.length; i += 1) {
    if (ids[i] <= ids[i - 1]) {
      problems.push(
        `post ids must ascend: ${ids[i - 1]} is not below ${ids[i]}`,
      );
    }
  }

  return { ok: problems.length === 0, problems, ids };
}

// A fixed checksum over the ids: multiply-accumulate with a large odd
// constant, folded into 64 bits. It is not cryptography; it exists so a
// changed POSTS.json changes the printed summary, making silent edits
// visible when two runs are compared side by side.
function checksum(ids: bigint[]): string {
  let acc = 0xcbf29ce484222325n;
  for (const id of ids) {
    acc = (acc ^ id) * 0x100000001b3n;
    acc &= 0xffffffffffffffffn;
  }
  return acc.toString(16).padStart(16, "0");
}

// The self-test feeds the auditor known-good and known-bad lists. If a
// future edit breaks a check, the program says so before trusting the
// real file, and exits nonzero without printing a summary.
function selfTest(): string[] {
  const failures: string[] = [];
  const good = [
    `https://x.com/${HANDLE}/status/100`,
    `https://x.com/${HANDLE}/status/250`,
  ];
  if (!audit(good).ok) {
    failures.push("self-test: a valid list was rejected");
  }
  const cases: Array<[string, string[]]> = [
    ["empty list", []],
    ["too many posts", [...good, ...good, ...good]],
    ["duplicate post", [good[0], good[0]]],
    ["descending ids", [good[1], good[0]]],
    ["wrong handle", ["https://x.com/someone_else/status/100"]],
    ["query string", [`${good[0]}?s=20`]],
    ["non-numeric id", [`https://x.com/${HANDLE}/status/abc`]],
  ];
  for (const [name, posts] of cases) {
    if (audit(posts).ok) {
      failures.push(`self-test: ${name} was accepted`);
    }
  }
  return failures;
}

function main(): number {
  const failures = selfTest();
  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(failure);
    }
    return 1;
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const raw = readFileSync(join(here, "POSTS.json"), "utf8");
  const problems: string[] = [];
  const posts = extractPosts(JSON.parse(raw), problems);
  const result = audit(posts);
  problems.push(...result.problems);

  if (problems.length > 0) {
    for (const problem of problems) {
      console.error(`problem: ${problem}`);
    }
    return 1;
  }

  // Deterministic output: same file in, same lines out, no timestamps,
  // no absolute paths, no locale-dependent formatting.
  console.log(`handle: ${HANDLE}`);
  console.log(`posts: ${result.ids.length}`);
  for (const id of result.ids) {
    console.log(`post: https://x.com/${HANDLE}/status/${id}`);
  }
  // The span between the first and last post id is a quick sanity signal:
  // four posts made in one sitting sit close together, so a wild span
  // hints that a link from another day slipped into the list.
  const span = result.ids[result.ids.length - 1] - result.ids[0];
  console.log(`id-span: ${span}`);
  console.log(`checksum: ${checksum(result.ids)}`);
  console.log("audit: ok");
  return 0;
}

process.exitCode = main();
