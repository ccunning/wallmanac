const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeRevision, resolveBuildRevision } = require('../buildInfo');

const ROOT = path.join(__dirname, '..');

// ── normalizeRevision ───────────────────────────────────────────────────────
test('full 40-character git SHA is shortened to 7 lowercase hex characters', () => {
  assert.strictEqual(
    normalizeRevision('A0BB073F1234567890ABCDEF1234567890ABCDEF'),
    'a0bb073'
  );
});

test('already-short 7-character git SHA passes through unchanged', () => {
  assert.strictEqual(normalizeRevision('a0bb073'), 'a0bb073');
});

test('whitespace is trimmed and non-hex strings are preserved', () => {
  assert.strictEqual(normalizeRevision('  a0bb073\n'), 'a0bb073');
  assert.strictEqual(normalizeRevision('unknown'), 'unknown');
  assert.strictEqual(normalizeRevision('a0bb073-dirty'), 'a0bb073-dirty');
});

test('empty or missing values normalize to null', () => {
  for (const empty of [undefined, null, '', '   ']) {
    assert.strictEqual(normalizeRevision(empty), null);
  }
});

// ── resolveBuildRevision ────────────────────────────────────────────────────
test('prefers BUILD_REVISION over REVISION and git', () => {
  let gitCalled = false;
  const rev = resolveBuildRevision(
    { BUILD_REVISION: '1234567890abcdef1234567890abcdef12345678', REVISION: 'deadbeef' },
    { exec: () => { gitCalled = true; return 'cafebabe'; } }
  );
  assert.strictEqual(rev, '1234567');
  assert.strictEqual(gitCalled, false);
});

test('falls back to REVISION env var when BUILD_REVISION is absent', () => {
  const rev = resolveBuildRevision(
    { REVISION: 'deadbeef1234567890abcdef1234567890abcdef' },
    { exec: () => { throw new Error('should not call git'); } }
  );
  assert.strictEqual(rev, 'deadbee');
});

test('falls back to git rev-parse when env var is unset or unknown', () => {
  const fromUnset = resolveBuildRevision({}, { exec: () => 'cafebabe\n' });
  const fromUnknown = resolveBuildRevision({ BUILD_REVISION: 'unknown' }, { exec: () => 'cafebabe\n' });
  assert.strictEqual(fromUnset, 'cafebab');
  assert.strictEqual(fromUnknown, 'cafebab');
});

test('returns unknown when env var is absent and git is unavailable', () => {
  const rev = resolveBuildRevision({}, { exec: () => { throw new Error('git not found'); } });
  assert.strictEqual(rev, 'unknown');
});

// ── build pipeline & UI wiring ──────────────────────────────────────────────
test('Dockerfile copies buildInfo.js and exposes BUILD_REVISION from ARG REVISION', () => {
  const dockerfile = fs.readFileSync(path.join(ROOT, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /COPY .*buildInfo\.js/);
  assert.match(dockerfile, /^ARG REVISION=/m);
  assert.match(dockerfile, /^ENV BUILD_REVISION="\$\{REVISION\}"/m);
});

test('CI workflow passes REVISION build-arg to docker build', () => {
  const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'docker-publish.yml'), 'utf8');
  assert.match(workflow, /REVISION=\$\{\{.*github\.sha.*\}\}/);
});

test('UI renders build hash in #build-hash and reloads when a new revision arrives', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.match(html, /<span id="build-hash"><\/span>/);

  const m = html.match(/^function updateBuildRevision\([\s\S]*?^\}/m);
  assert.ok(m, 'updateBuildRevision not found in public/index.html');

  const el = { textContent: '', title: '' };
  let reloads = 0;
  const run = new Function(
    'document',
    'window',
    `let loadedBuildRevision = null;\n${m[0]}\nreturn { updateBuildRevision };`
  )(
    { getElementById: (id) => (id === 'build-hash' ? el : null) },
    { location: { reload: () => { reloads++; } } }
  );

  run.updateBuildRevision('a0bb073');
  assert.strictEqual(el.textContent, 'a0bb073');
  assert.strictEqual(el.title, 'Build a0bb073');
  assert.strictEqual(reloads, 0);

  // Same revision on subsequent poll does not reload.
  run.updateBuildRevision('a0bb073');
  assert.strictEqual(reloads, 0);

  // Different revision after auto-update triggers a reload.
  run.updateBuildRevision('b1cc184');
  assert.strictEqual(reloads, 1);
});
