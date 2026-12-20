# Build notes

- Competition opened 2026-12-19T20:00:00Z; deadline
  2026-12-20T20:00:00Z. This repository was created after opening,
  on 2026-12-20 (Asia/Shanghai).
- Pool floor: 2130763312912814529, re-verified unchanged in the kit.
  The four highest-exposure pool posts were selected (see pool.md).
- Play codes were fetched from the official API before posting and
  written only into the posts themselves.
- Drafts were checked against the twenty entry posts of the previous
  five fields: no exact duplicate, maximum word-set Jaccard 0.278,
  pairwise maximum 0.132 after stripping links, mentions and codes.
- Posts were made from the laptop browser under a single-task lock;
  each answered pool post showed a filled pink heart before quoting.
  Posting was split across two sittings on 2026-12-20 because the
  laptop tunnel dropped; the first two quotes went out at
  09:31/09:33 UTC, the last two at 09:40/09:42 UTC.
- Every post was read back through FxTwitter's public read: author,
  quoted pool id and creation time all verified.
- `main.ts` audits POSTS.json offline, self-tests on every run, and
  copies the audited file byte for byte; two runs are identical.
