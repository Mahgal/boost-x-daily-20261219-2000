// Offline audit for this boost-x entry.
//
// The entry itself is four quote posts on X. This program never touches
// the network: it reads POSTS.json, checks the shape the bounty asks
// for, runs a small self-test, and prints a deterministic summary.
// Running it twice produces byte-identical output.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type PostList = {
  posts: string[];
};

type Finding = {
  level: "ok" | "fail";
  label: string;
  detail: string;
};

const HERE = dirname(fileURLToPath(import.meta.url));
const POSTS_PATH = join(HERE, "POSTS.json");
const EXPECTED_HANDLE = "Borjigin_Mahgal";
const MIN_POSTS = 1;
const MAX_POSTS = 4;

// A status URL is https://x.com/<handle>/status/<digits> and nothing else.
const STATUS_URL = /^https:\/\/x\.com\/([A-Za-z0-9_]+)\/status\/(\d+)$/;

function parsePostList(raw: string): PostList {
  const value: unknown = JSON.parse(raw);
  if (typeof value !== "object" || value === null) {
    throw new Error("POSTS.json must hold an object");
  }
  const posts = (value as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    throw new Error("POSTS.json needs a posts array");
  }
  for (const item of posts) {
    if (typeof item !== "string") {
      throw new Error("every post entry must be a string URL");
    }
  }
  return { posts: posts as string[] };
}

function audit(list: PostList): Finding[] {
  const findings: Finding[] = [];
  const count = list.posts.length;

  findings.push({
    level: count >= MIN_POSTS && count <= MAX_POSTS ? "ok" : "fail",
    label: "post count",
    detail: `${count} posts, allowed ${MIN_POSTS} to ${MAX_POSTS}`,
  });

  const seen = new Set<string>();
  let duplicates = 0;
  for (const url of list.posts) {
    if (seen.has(url)) duplicates += 1;
    seen.add(url);
  }
  findings.push({
    level: duplicates === 0 ? "ok" : "fail",
    label: "no duplicates",
    detail: duplicates === 0 ? "all URLs distinct" : `${duplicates} repeated`,
  });

  for (const url of list.posts) {
    const match = STATUS_URL.exec(url);
    if (match === null) {
      findings.push({ level: "fail", label: "url shape", detail: url });
      continue;
    }
    const handle = match[1];
    const id = match[2];
    findings.push({
      level: handle === EXPECTED_HANDLE ? "ok" : "fail",
      label: "author handle",
      detail: `${handle} status ${id}`,
    });
  }

  // Snowflake ids grow with time, so a sorted list is a posting order.
  const ids = list.posts
    .map((url) => STATUS_URL.exec(url)?.[2])
    .filter((id): id is string => id !== undefined)
    .map((id) => BigInt(id));
  const ascending = ids.every((id, i) => i === 0 || id > ids[i - 1]);
  findings.push({
    level: ascending ? "ok" : "fail",
    label: "posting order",
    detail: ascending ? "ids strictly ascending" : "ids out of order",
  });

  return findings;
}

function selfTest(): void {
  const good = parsePostList(
    JSON.stringify({
      posts: [`https://x.com/${EXPECTED_HANDLE}/status/123`],
    }),
  );
  const goodFindings = audit(good);
  if (goodFindings.some((f) => f.level === "fail")) {
    throw new Error("self-test: a valid list failed the audit");
  }
  const bad = parsePostList(
    JSON.stringify({ posts: ["https://example.com/not-a-post"] }),
  );
  const badFindings = audit(bad);
  if (!badFindings.some((f) => f.level === "fail")) {
    throw new Error("self-test: an invalid list passed the audit");
  }
}

function main(): void {
  selfTest();
  const raw = readFileSync(POSTS_PATH, "utf8");
  const list = parsePostList(raw);
  const findings = audit(list);

  const lines: string[] = [];
  lines.push("boost-x entry audit (offline)");
  for (const finding of findings) {
    const mark = finding.level === "ok" ? "ok  " : "FAIL";
    lines.push(`${mark} ${finding.label}: ${finding.detail}`);
  }
  const failed = findings.filter((f) => f.level === "fail").length;
  const passed = findings.length - failed;
  lines.push(`checks: ${passed} passed, ${failed} failed`);
  lines.push(
    failed === 0
      ? `result: ${list.posts.length} posts ready`
      : `result: ${failed} finding(s) to fix`,
  );
  process.stdout.write(lines.join("\n") + "\n");
  if (failed > 0) process.exitCode = 1;
}

main();
