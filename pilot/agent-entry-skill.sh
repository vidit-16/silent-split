#!/bin/sh
# Track 04 skill run: a fresh copy of the fixture app with the skill installed, then Codex CLI does the job.
# Inputs: /skill (the skill, read-only), /variant/task.md (the person's request), /run/flagsmith.env (CLI credentials).
# Outputs: /out/codex.jsonl, /out/codex.stderr, /out/agent.diff, /out/workspace/ (without node_modules)
set -e
cp -a /opt/fixture/. /work/
mkdir -p /work/.agents/skills
cp -a /skill /work/.agents/skills/flagsmith-experiment
cd /work
printf 'node_modules/\n.agents/\n' > .gitignore
git init -q && git add -A && git commit -qm "baseline"
if [ -f /auth/auth.json ]; then
  mkdir -p "$HOME/.codex" && cp /auth/auth.json "$HOME/.codex/auth.json" && chmod 600 "$HOME/.codex/auth.json"
else
  printenv OPENAI_API_KEY | codex login --with-api-key >/dev/null 2>&1
fi
start=$(date +%s)
set +e
codex exec --json -m "$MODEL" --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check --ephemeral -C /work \
  "$(cat /variant/task.md)" > /out/codex.jsonl 2> /out/codex.stderr
code=$?
set -e
echo "{\"exit_code\": $code, \"seconds\": $(( $(date +%s) - start ))}" > /out/agent-meta.json
git add -A >/dev/null 2>&1; git diff --cached > /out/agent.diff || true
mkdir -p /out/workspace && tar --exclude=node_modules --exclude=.agents -cf - . | tar -xf - -C /out/workspace
