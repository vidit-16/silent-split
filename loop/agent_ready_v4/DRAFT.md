# Draft: agent_ready_v4

Drafted 2026-11-26T19:55:06.995Z from 52 graded runs of `agent_ready_v3` in round `v3`.
Wired correctly: 48 of 52. Status: **awaiting approval**. Nothing changes until a person runs
`node scripts/loop.mjs approve --name agent_ready_v4`.

## What went wrong

| Failure | Runs | Fix in the library |
|---|---|---|
| new_identity_per_request | 2 of 52 | One identifier per visitor, checked (not proposed: too rare, or already in the docs) |
| crash:other | 1 of 52 | none: read these runs by hand |
| other | 1 of 52 | none: read these runs by hand |

## Proposed additions to the checklist

None. No failure is common enough, or the docs already cover it.

