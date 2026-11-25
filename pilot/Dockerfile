# One image for both jobs:
# - agent runs: a fresh copy of the fixture app + one docs variant, then Codex CLI edits it
# - grading: runs the edited app with the fixture's preinstalled node_modules
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g @openai/codex@0.172.0

COPY fixture /opt/fixture
RUN cd /opt/fixture && npm install --omit=dev --no-audit --no-fund

COPY TASK.md /opt/TASK.md
COPY agent-entry.sh /usr/local/bin/agent-entry
RUN sed -i 's/\r$//' /usr/local/bin/agent-entry && chmod +x /usr/local/bin/agent-entry \
 && git config --global user.email "runner@localhost" && git config --global user.name "runner"

WORKDIR /work
