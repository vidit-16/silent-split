# Request bodies

All calls pipe the JSON body in: `printf '%s' '{...}' | flagsmith api <path> -X POST --input -`. `$ENV` is the environment's client key.

## Metric: `POST api/v1/environments/$ENV/experiment-metrics/`

```json
{ "name": "signup_clicked", "description": "A visitor signed up.", "aggregation": "occurrence", "direction": "up",
  "definition": { "version": 1, "event": "signup_clicked" } }
```

`aggregation` is `occurrence` (did it happen), `count` or `mean` (with a value). `direction` is `up` or `down`.
Reuse a metric with the same name if `GET` on the same path already lists one.

## Experiment: `POST api/v1/environments/$ENV/experiments/`

```json
{
  "feature": 123,
  "name": "Sign-up button label",
  "hypothesis": "\"Start free trial\" gets more sign-ups than \"Sign up\".",
  "metrics": [ { "metric": 45, "expected_direction": "increase" } ],
  "experiment_rollout": {
    "enabled": true, "rollout_percentage": 100,
    "feature_state_value": { "type": "string", "value": "Sign up" },
    "multivariate_feature_state_values": [ { "multivariate_feature_option": 678, "percentage_allocation": 50 } ]
  }
}
```

`feature` is the flag's id, `multivariate_feature_option` each variation's id (both from `feature get`).
Guardrails are extra `metrics` entries with `expected_direction` `not_increase` or `not_decrease`.
The allocations of the variations plus control make 100.

## Complete: `POST api/v1/environments/$ENV/experiments/$EXP/complete/`

```json
{ "rollout_decision": "variant", "rollout_variant": 678 }
```

or `{ "rollout_decision": "control" }`. Completing rolls the choice out to everyone in that environment.

## Reading results

`results.payload.metrics[]` has `metric_id`, `variants` (per variation: `n`, `sum`) and `inference` (per
variation: `lift`, `ci_low`, `ci_high`, `chance_to_win`). No `inference` means Flagsmith withheld a verdict.
