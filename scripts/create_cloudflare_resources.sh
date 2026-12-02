#!/usr/bin/env bash
set -euo pipefail
# Require the target account; Wrangler reads this value from the environment.
: "${CLOUDFLARE_ACCOUNT_ID:?}"
WRANGLER=wrangler
DEPLOY_TARGET="${DEPLOY_TARGET:-production}"
PAGES_PROJECT_RETRY_DELAY_SECONDS="${PAGES_PROJECT_RETRY_DELAY_SECONDS:-5}"

case "$DEPLOY_TARGET" in
  production) DATABASE_NAME="listen_engine_db" ;;
  staging) DATABASE_NAME="listen_engine_db_staging" ;;
  *) echo "DEPLOY_TARGET must be production or staging." >&2; exit 1 ;;
esac

# D1 database
if ! $WRANGLER d1 info "$DATABASE_NAME" > /dev/null 2>&1; then
  echo "Creating D1 database: $DATABASE_NAME"
  $WRANGLER d1 create "$DATABASE_NAME"
fi

D1_DATABASE_ID="$($WRANGLER d1 list --json | node scripts/resolve_d1_database_id.mjs "$DATABASE_NAME")"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  printf 'd1_database_id=%s\n' "$D1_DATABASE_ID" >> "$GITHUB_OUTPUT"
else
  printf 'CLOUDFLARE_D1_DATABASE_ID=%s\n' "$D1_DATABASE_ID"
fi

# Pages project (idempotent; needed before any `wrangler pages deploy`/`functions build`)
if [[ -n "${CLOUDFLARE_PAGES_PROJECT_NAME:-}" ]]; then
  pages_project_exists() {
    local projects
    if ! projects="$($WRANGLER pages project list --json 2>/dev/null)"; then
      return 1
    fi
    PROJECT_NAME="$CLOUDFLARE_PAGES_PROJECT_NAME" node -e '
      const fs = require("node:fs");
      const data = JSON.parse(fs.readFileSync(0, "utf8"));
      const projects = Array.isArray(data) ? data : (data.result ?? []);
      const exists = projects.some((project) =>
        project.name === process.env.PROJECT_NAME ||
        project["Project Name"] === process.env.PROJECT_NAME
      );
      process.exit(exists ? 0 : 1);
    ' <<< "$projects"
  }

  project_ready=0
  for attempt in 1 2 3; do
    if pages_project_exists; then
      echo "Pages project is ready: $CLOUDFLARE_PAGES_PROJECT_NAME"
      project_ready=1
      break
    fi

    echo "Creating Pages project (attempt $attempt): $CLOUDFLARE_PAGES_PROJECT_NAME"
    create_output="$($WRANGLER pages project create "$CLOUDFLARE_PAGES_PROJECT_NAME" --production-branch main 2>&1)" || {
      printf '%s\n' "$create_output" >&2

      # A malformed or failed response can still mean Cloudflare created the project.
      if pages_project_exists; then
        echo "Pages project was created despite the API error: $CLOUDFLARE_PAGES_PROJECT_NAME"
        project_ready=1
        break
      fi

      if ! printf '%s\n' "$create_output" | grep -Eq '429|502|503|504|no healthy upstream|malformed response'; then
        echo "Failed to create Pages project: $CLOUDFLARE_PAGES_PROJECT_NAME" >&2
        exit 1
      fi

      if [[ "$attempt" -lt 3 ]]; then
        echo "Cloudflare returned a transient error; retrying in $PAGES_PROJECT_RETRY_DELAY_SECONDS seconds..."
        sleep "$PAGES_PROJECT_RETRY_DELAY_SECONDS"
        continue
      fi

      echo "Failed to create Pages project after 3 attempts: $CLOUDFLARE_PAGES_PROJECT_NAME" >&2
      exit 1
    }
    printf '%s\n' "$create_output"
    project_ready=1
    break
  done

  if [[ "$project_ready" -ne 1 ]]; then
    echo "Pages project was not created: $CLOUDFLARE_PAGES_PROJECT_NAME" >&2
    exit 1
  fi
fi

if [[ "${D1_ONLY:-false}" == "true" ]]; then
  exit 0
fi

# R2 bucket
$WRANGLER r2 bucket create listen-audio || true

# KV namespace
$WRANGLER kv namespace create CACHE || true

# Queue
if ! $WRANGLER queues list | grep -Fq "transcription" > /dev/null 2>&1; then
  echo "Creating Queue transcription"
  $WRANGLER queues create transcription || true
fi

if ! $WRANGLER queues list | grep -Fq "transcription-dlq" > /dev/null 2>&1; then
  echo "Creating Queue transcription-dlq"
  $WRANGLER queues create transcription-dlq || true
fi

echo "All resources verified/created"

