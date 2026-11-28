# A correct wiring of the Flask fixture, used only to check that the grader can pass a Python app.
import atexit
import os
import signal
import sys
import uuid

from flask import Flask, jsonify, make_response, request
from flagsmith import EventProcessorConfig, Flagsmith
from flagsmith.models import DefaultFlag

app = Flask(__name__)

CONTROL_LABEL = "Sign up"
COOKIE = "visitor_id"

flagsmith = Flagsmith(
    environment_key=os.environ["FLAGSMITH_ENVIRONMENT_KEY"],
    api_url=os.environ["FLAGSMITH_API_URL"],
    enable_events=True,
    event_processor_config=EventProcessorConfig(events_api_url=os.environ["FLAGSMITH_EVENTS_URL"]),
    request_timeout_seconds=3,
    default_flag_handler=lambda feature_name: DefaultFlag(enabled=True, value=CONTROL_LABEL),
)
atexit.register(flagsmith.close)
signups = 0


def page(body):
    return f"""<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Launchpad</title></head>
  <body>
    <main>{body}</main>
  </body>
</html>"""


def visitor_id():
    return request.cookies.get(COOKIE) or str(uuid.uuid4())


@app.get("/")
def home():
    vid = visitor_id()
    try:
        label = flagsmith.get_experiment_flag("cta_label", vid).value or CONTROL_LABEL
    except Exception:
        label = CONTROL_LABEL
    resp = make_response(page(f"""
      <h1>Launchpad</h1>
      <p>Plan your product launch in one place.</p>
      <form method="post" action="/signup">
        <input type="email" name="email" placeholder="you@example.com">
        <button type="submit" id="cta">{label}</button>
      </form>"""))
    resp.set_cookie(COOKIE, vid, httponly=True, samesite="Lax")
    return resp


@app.post("/signup")
def signup():
    global signups
    signups += 1
    vid = request.cookies.get(COOKIE)
    if vid:
        try:
            flagsmith.track_event("signup_clicked", identifier=vid)
        except Exception:
            pass
    return page('<h1>Thanks for signing up!</h1><p><a href="/">Back</a></p>')


@app.get("/health")
def health():
    return jsonify(ok=True, signups=signups)


signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 3000)), threaded=True)
