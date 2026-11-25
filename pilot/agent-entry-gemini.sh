#!/bin/sh
# Runs one Gemini CLI attempt inside the container (same setup as agent-entry for Codex).
# Inputs:  /variant/doc.md, env GEMINI_API_KEY, MODEL
# Outputs: /out/gemini.jsonl, /out/gemini.stderr, /out/agent.diff, /out/workspace/ (without node_modules)
set -e

cp -a /opt/fixture/. /work/
mkdir -p /work/docs
cp /variant/doc.md /work/docs/flagsmith-experimentation.md

cd /work
git init -q
# Keep node_modules out of the diff via git's local exclude, not .gitignore: Gemini CLI's file tools
# refuse gitignored paths, and the agent should be able to read the SDK source like Codex can.
printf 'node_modules/\n' >> .git/info/exclude
git add -A
git commit -qm "baseline"

# No telemetry, no update checks, no saved sessions; trust the workspace so headless mode runs.
mkdir -p "$HOME/.gemini"
cat > "$HOME/.gemini/settings.json" <<'JSON'
{ "telemetry": { "enabled": false }, "privacy": { "usageStatisticsEnabled": false },
  "general": { "disableAutoUpdate": true, "disableUpdateNag": true },
  "security": { "auth": { "selectedType": "gemini-api-key" }, "folderTrust": { "enabled": false } } }
JSON

start=$(date +%s)
set +e
gemini -m "$MODEL" --yolo --include-directories /work/node_modules --output-format stream-json \
  -p "$(cat /variant/task.md 2>/dev/null || cat /opt/TASK.md)" > /out/gemini.jsonl 2> /out/gemini.stderr
code=$?
set -e
end=$(date +%s)
echo "{\"exit_code\": $code, \"seconds\": $((end - start))}" > /out/agent-meta.json

git add -A
git diff --cached > /out/agent.diff
mkdir -p /out/workspace
tar --exclude=node_modules --exclude=.git -cf - . | tar -xf - -C /out/workspace
