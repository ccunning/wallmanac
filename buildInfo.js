const { execFileSync } = require('child_process');

// Normalize a revision string for compact display. Full git SHAs (such as
// GitHub Actions' 40-char github.sha) are shortened to 7 characters to match
// `git rev-parse --short HEAD` and the `:sha-xxxxxxx` Docker tags.
function normalizeRevision(raw) {
  const rev = typeof raw === 'string' ? raw.trim() : '';
  if (!rev) return null;
  return /^[0-9a-f]{8,40}$/i.test(rev) ? rev.slice(0, 7).toLowerCase() : rev;
}

function resolveBuildRevision(env = process.env, { gitDir = __dirname, exec = execFileSync } = {}) {
  const fromEnv = normalizeRevision(env.BUILD_REVISION || env.REVISION);
  if (fromEnv && fromEnv !== 'unknown') return fromEnv;

  try {
    const out = exec('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: gitDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const fromGit = normalizeRevision(out);
    if (fromGit) return fromGit;
  } catch (_) {
    // Expected inside Docker images where .git and git are absent.
  }

  return fromEnv || 'unknown';
}

module.exports = { normalizeRevision, resolveBuildRevision };
