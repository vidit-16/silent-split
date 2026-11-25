#!/bin/sh
# Runs one agent attempt inside the container.
# Inputs:  /variant/doc.md (docs variant), env OPENAI_API_KEY, MODEL
# Outputs: /out/codex.jsonl, /out/codex.stderr, /out/agent.diff, /out/workspace/ (without node_modules)
set -e

cp -a /opt/fixture/. /work/
mkdir -p /work/docs
cp /variant/doc.md /work/docs/flagsmith-experimentation.md

cd /work
printf 'node_modules/\n' > .gitignore
git init -q
git add -A
git commit -qm "baseline"

# Auth: a ChatGPT login file mounted at /auth/auth.json (copied into this container only),
# otherwise the API key from the environment.
PROVIDER_ARGS=""
if [ "$PROVIDER" = "openrouter" ]; then
  # Open models through OpenRouter's Responses API; the key stays in the environment.
  PROVIDER_ARGS="openrouter"
elif [ -f /auth/auth.json ]; then
  mkdir -p "$HOME/.codex"
  cp /auth/auth.json "$HOME/.codex/auth.json"
  chmod 600 "$HOME/.codex/auth.json"
else
  printenv OPENAI_API_KEY | codex login --with-api-key >/dev/null 2>&1
fi

start=$(date +%s)
set +e
if [ -n "$PROVIDER_ARGS" ]; then
  set -- -c model_provider=openrouter \
    -c 'model_providers.openrouter={name="OpenRouter",base_url="https://openrouter.ai/api/v1",env_key="OPENROUTER_API_KEY",wire_api="responses"}'
else
  set --
fi
codex exec --json "$@" \
  -m "$MODEL" \
  --dangerously-bypass-approvals-and-sandbox \
  --skip-git-repo-check \
  --ephemeral \
  -C /work \
  "$(cat /variant/task.md 2>/dev/null || cat /opt/TASK.md)" > /out/codex.jsonl 2> /out/codex.stderr
code=$?
set -e
end=$(date +%s)
echo "{\"exit_code\": $code, \"seconds\": $((end - start))}" > /out/agent-meta.json

git add -A
git diff --cached > /out/agent.diff
mkdir -p /out/workspace
tar --exclude=node_modules --exclude=.git -cf - . | tar -xf - -C /out/workspace
