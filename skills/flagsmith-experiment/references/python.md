# Python (`flagsmith` 6.3.0 or later)

```python
import os, signal, sys
from flagsmith import EventProcessorConfig, Flagsmith
from flagsmith.models import DefaultFlag   # not exported from `flagsmith` itself

# Once, at startup.
flagsmith = Flagsmith(
    environment_key=os.environ["FLAGSMITH_ENVIRONMENT_KEY"],   # server-side key
    api_url=os.environ.get("FLAGSMITH_API_URL"),               # self-hosted: http://host:8000/api/v1/
    enable_events=True,
    event_processor_config=EventProcessorConfig(events_api_url=os.environ.get("FLAGSMITH_EVENTS_URL")),  # not a dict
    request_timeout_seconds=3,
    default_flag_handler=lambda name: (
        DefaultFlag(enabled=True, value="CONTROL") if name == "FLAG" else DefaultFlag(enabled=False, value=None)
    ),
)
signal.signal(signal.SIGTERM, lambda *_: (flagsmith.close(), sys.exit(0)))
```

Exposure, in the request that renders the variation:

```python
try:
    label = flagsmith.get_experiment_flag("FLAG", identifier=visitor_id).value or "CONTROL"
except Exception:
    label = "CONTROL"
```

Conversion, in the success handler, with the same `visitor_id`:

```python
flagsmith.track_event("EVENT", identifier=visitor_id)
```

There is no `flagsmith.track` or `identify` in the server SDK; those are the browser SDK's.

Identifier (Flask): `visitor_id = request.cookies.get("vid") or str(uuid.uuid4())`, then
`response.set_cookie("vid", visitor_id, httponly=True, samesite="Lax")`.
