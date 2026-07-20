#!/usr/bin/env node
/**
 * Cross-tool local infrastructure helper.
 *
 * `npm run infra:up` / `npm run infra:down` route here so the project works no
 * matter which Compose implementation a developer has installed:
 *   • Docker Compose v2   → `docker compose`
 *   • Docker Compose v1   → `docker-compose`
 *   • Podman              → `podman compose`
 *
 * It probes each candidate's `… version` and uses the first that actually
 * responds, which also sidesteps broken shims (e.g. a `docker` whose `compose`
 * plugin errors on `-d`). If none works, it prints a plain `docker run`
 * fallback so you are never blocked.
 */
import { spawnSync } from 'node:child_process';

const action = process.argv[2] === 'down' ? 'down' : 'up';
const runArgs = action === 'up' ? ['up', '-d'] : ['down'];

/** [binary, subcommand-prefix] pairs, in order of preference. */
const candidates = [
  ['docker', ['compose']],
  ['docker-compose', []],
  ['podman', ['compose']],
];

/** True if `<bin> <prefix> version` exits cleanly (the impl really works). */
function composeWorks(bin, prefix) {
  const res = spawnSync(bin, [...prefix, 'version'], { stdio: 'ignore' });
  return res.error === undefined && res.status === 0;
}

const chosen = candidates.find(([bin, prefix]) => composeWorks(bin, prefix));

if (!chosen) {
  console.error(
    [
      '',
      '✗ No working Docker/Podman Compose was found on your PATH.',
      '',
      'Start the two services directly instead (works with docker OR podman):',
      '',
      '  docker run -d --name aether-postgres \\',
      '    -e POSTGRES_USER=aether -e POSTGRES_PASSWORD=aether -e POSTGRES_DB=aether_isle \\',
      '    -p 5432:5432 postgres:16-alpine',
      '',
      '  docker run -d --name aether-redis -p 6379:6379 redis:7-alpine',
      '',
      'To stop/remove them later:',
      '  docker rm -f aether-postgres aether-redis',
      '',
      'Or point DATABASE_URL / REDIS_URL in your .env at existing instances.',
      '',
    ].join('\n'),
  );
  process.exit(1);
}

const [bin, prefix] = chosen;
console.log(`→ Using "${[bin, ...prefix].join(' ')}" to bring services ${action}…`);
const res = spawnSync(bin, [...prefix, ...runArgs], { stdio: 'inherit' });
process.exit(res.status ?? (res.error ? 1 : 0));
