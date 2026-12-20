# boost-x-daily-20261219-2000

![make.fun](https://make.fun/badge/boost-x-daily-20261219-2000.svg)
![rank](https://make.fun/badge/boost-x-daily-20261219-2000/Mahgal/boost-x-daily-20261219-2000/rank.svg)
![reward](https://make.fun/badge/boost-x-daily-20261219-2000/Mahgal/boost-x-daily-20261219-2000/reward.svg)

Entry for the make.fun bounty
[boost-x-daily-20261219-2000](https://make.fun/bounty/boost-x-daily-20261219-2000):
four quote posts by @Borjigin_Mahgal, each answering a different
@makefunai pool post, each carrying the bounty link, the @makefunai tag
and a play code, with a like on every answered pool post.

`POSTS.json` names the four posts. `main.ts` (Node, standard library
only, no network) audits that list offline — one to four distinct, bare,
HTTPS status addresses from a single account, plausible snowflake ids,
no placeholders, no query strings — digests the canonical list with
SHA-256, self-tests its own audit on every run, and copies the audited
file byte for byte.

Run it twice; the outputs must be identical to each other and to
`POSTS.json`:

```sh
mkdir -p out1 out2
MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out1 node main.ts
MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out2 node main.ts
cmp POSTS.json out1/POSTS.json && cmp out1/POSTS.json out2/POSTS.json
```

The posts and likes stay up until the results are out and any prize is
paid (`posts_kept: true`).
