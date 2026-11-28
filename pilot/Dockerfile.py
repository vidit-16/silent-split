# The Python version of the sandbox: the same Codex CLI, with a Flask copy of the fixture app and
# Flagsmith's Python SDK preinstalled (agents have no internet). Also used to run the graded app.
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates python3 python3-venv \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g @openai/codex@0.172.0

COPY fixture-py /opt/fixture
RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r /opt/fixture/requirements.txt
ENV PATH="/opt/venv/bin:$PATH" PYTHONUNBUFFERED=1

COPY agent-entry-py.sh /usr/local/bin/agent-entry
RUN sed -i 's/\r$//' /usr/local/bin/agent-entry && chmod +x /usr/local/bin/agent-entry \
 && git config --global user.email "runner@localhost" && git config --global user.name "runner"

WORKDIR /work
