# Local setup (done 2026-11-24)

## What's running
- **Self-hosted Flagsmith** (official `flagsmith/docker-compose.yml`, `EXPERIMENTATION_ENABLED=true`): Docker Compose project `toggle-flagsmith`
  - Dashboard and API: http://localhost:8000. Admin login is in `.local/flagsmith-admin.env`, which is not committed.
  - Start/stop:
    ```powershell
    docker compose -p toggle-flagsmith -f flagsmith/docker-compose.yml up -d
    docker compose -p toggle-flagsmith -f flagsmith/docker-compose.yml stop
    ```
- Organisation **Toggle Wars** → project **toggle-experiment** (id 1) → environments **Development** (`5HWQXEsmJwGmHoeY3F8DhJ`) and **Production** (`5xqDBGz7xHr7uBAAyNgnJ6`).
- Each environment has a **warehouse = Flagsmith database** (Postgres), status `connected`. Results compute in seconds locally; there's no hours-long wait like on Cloud.
- `.env` holds the API URL, events URL, the Development server key, the environment key, the admin API key and the project id. It is gitignored.

## Smoke test
A throwaway experiment (`smoke_test` flag, `smoke_converted` metric, experiment id 1) ran in Development; it was completed on 27 Nov with control rolled out.
- **400 simulated visitors** were bucketed. Every repeat visit got the same variant.
- **Exposures and conversions were accepted** by the events endpoint.
- **Results computed:**
  - lift +20.9%
  - credible interval −11.8% … +53.5%
  - 89.5% chance to win

  The interval crosses zero, so this is not a win. It's a good demo of why "89%" isn't a verdict.

## Scripts
```powershell
node scripts/simulate.mjs --flag <flag> --event <event> --n 300 --rates control=0.30,treatment=0.36
```
- Use `--value-min 50 --value-max 500` for sum or mean metrics, for example donation amounts.
- Omit `--rates` for an A/A run.
- Each run uses a fresh identifier prefix, and it checks that a repeat call returns the same variant.

```powershell
node scripts/results.mjs <experimentId>
```
This refreshes and prints lift, credible interval, chance to win, SRM p-value and the time series.

## Gotchas found (not in the docs)
1. **Self-hosted warehouse type.** On self-hosted, the "Flagsmith database" warehouse is `warehouse_type: "postgres"` with `config: {"source": "flagsmith_database"}`. Creating `warehouse_type: "flagsmith"` (the Cloud-managed option) makes the SDK events endpoint return **404 for every event**, and the SDK drops them, only logging a warning.
2. **Events URL.** Self-hosted SDK events URL = `http://localhost:8000/api/`. The SDK appends `v1/events`.
3. **Variation keys.** Multivariate options need a `key` (`POST /projects/{id}/features/{fid}/mv-options/` with `key`), or no exposures are recorded.
4. **Control value shape.** The experiment's control value must be an object: `experiment_rollout.feature_state_value = {"type": "string", "value": "control"}`.
5. **Admin API auth.** Use the header `Authorization: Api-Key <master key>`.
