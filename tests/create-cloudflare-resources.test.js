import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const repositoryRoot = path.resolve(import.meta.dirname, '..');
const scriptPath = path.join(repositoryRoot, 'scripts/create_cloudflare_resources.sh');

async function createFakeWrangler(mode) {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'cloudflare-resources-test-'));
    const binDirectory = path.join(directory, 'bin');
    const stateDirectory = path.join(directory, 'state');
    const fakeWrangler = path.join(binDirectory, 'wrangler');

    await import('node:fs/promises').then(({ mkdir }) => Promise.all([
        mkdir(binDirectory),
        mkdir(stateDirectory),
    ]));

    await writeFile(fakeWrangler, `#!/usr/bin/env bash
set -euo pipefail
STATE_DIR="${stateDirectory}"

if [[ "$1" == "d1" && "$2" == "info" ]]; then
  exit 0
fi

if [[ "$1" == "d1" && "$2" == "list" ]]; then
  printf '%s\\n' '[{"name":"listen_engine_db","uuid":"database-id"}]'
  exit 0
fi

if [[ "$1" == "pages" && "$2" == "project" && "$3" == "list" ]]; then
  if [[ -f "$STATE_DIR/project-created" ]]; then
    printf '%s\\n' '[{"Project Name":"community-listening-engine"}]'
  else
    printf '%s\\n' '[]'
  fi
  exit 0
fi

if [[ "$1" == "pages" && "$2" == "project" && "$3" == "create" ]]; then
  count=0
  if [[ -f "$STATE_DIR/create-count" ]]; then
    count="$(cat "$STATE_DIR/create-count")"
  fi
  count=$((count + 1))
  printf '%s\\n' "$count" > "$STATE_DIR/create-count"

  case "${mode}" in
    success)
      touch "$STATE_DIR/project-created"
      printf '%s\\n' 'Created the Pages project.'
      ;;
    transient-once)
      if [[ "$count" -eq 1 ]]; then
        printf '%s\\n' '503 Service Unavailable: no healthy upstream' >&2
        exit 1
      fi
      touch "$STATE_DIR/project-created"
      printf '%s\\n' 'Created the Pages project.'
      ;;
    created-despite-error)
      touch "$STATE_DIR/project-created"
      printf '%s\\n' 'Received a malformed response from the API' >&2
      exit 1
      ;;
    permanent-error)
      printf '%s\\n' 'Authentication failed' >&2
      exit 1
      ;;
  esac
  exit 0
fi

printf 'Unexpected fake Wrangler command: %s\\n' "$*" >&2
exit 2
`, 'utf8');
    await chmod(fakeWrangler, 0o755);

    return { binDirectory, stateDirectory };
}

async function runResourceScript(mode) {
    const { binDirectory, stateDirectory } = await createFakeWrangler(mode);
    if (mode === 'existing') {
        await writeFile(path.join(stateDirectory, 'project-created'), '', 'utf8');
    }

    const result = spawnSync('bash', [scriptPath], {
        cwd: repositoryRoot,
        encoding: 'utf8',
        env: {
            ...process.env,
            PATH: `${binDirectory}${path.delimiter}${process.env.PATH}`,
            CLOUDFLARE_ACCOUNT_ID: 'test-account-id',
            CLOUDFLARE_PAGES_PROJECT_NAME: 'community-listening-engine',
            D1_ONLY: 'true',
            PAGES_PROJECT_RETRY_DELAY_SECONDS: '0',
        },
    });

    let createCount = 0;
    try {
        createCount = Number((await readFile(path.join(stateDirectory, 'create-count'), 'utf8')).trim());
    } catch {
        createCount = 0;
    }

    return { ...result, createCount };
}

test('the resource script skips Pages creation when the project already exists', async () => {
    const result = await runResourceScript('existing');

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.createCount, 0);
    assert.match(result.stdout, /Pages project is ready/);
});

test('the resource script retries a transient Pages API failure', async () => {
    const result = await runResourceScript('transient-once');

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.createCount, 2);
    assert.match(result.stdout, /attempt 2/);
});

test('the resource script accepts a project created despite a malformed response', async () => {
    const result = await runResourceScript('created-despite-error');

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.createCount, 1);
    assert.match(result.stdout, /created despite the API error/);
});

test('the resource script does not retry a permanent Pages API failure', async () => {
    const result = await runResourceScript('permanent-error');

    assert.notEqual(result.status, 0);
    assert.equal(result.createCount, 1);
    assert.match(result.stderr, /Authentication failed/);
});
