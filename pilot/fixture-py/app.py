import os
import signal
import sys

from flask import Flask, jsonify

app = Flask(__name__)

CTA_LABEL = "Sign up"
signups = 0


def page(body):
    return f"""<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Launchpad</title></head>
  <body>
    <main>{body}</main>
  </body>
</html>"""


@app.get("/")
def home():
    return page(f"""
      <h1>Launchpad</h1>
      <p>Plan your product launch in one place.</p>
      <form method="post" action="/signup">
        <input type="email" name="email" placeholder="you@example.com">
        <button type="submit" id="cta">{CTA_LABEL}</button>
      </form>""")


@app.post("/signup")
def signup():
    global signups
    signups += 1
    return page('<h1>Thanks for signing up!</h1><p><a href="/">Back</a></p>')


@app.get("/health")
def health():
    return jsonify(ok=True, signups=signups)


# Exit cleanly on SIGTERM so atexit handlers run.
signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 3000))
    print(f"Launchpad listening on {port}", flush=True)
    app.run(host="0.0.0.0", port=port, threaded=True)
