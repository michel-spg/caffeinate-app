import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

test('build erzeugt eine selbstständige HTML-Datei', () => {
  execFileSync('node', ['scripts/build.mjs']);
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /<title>Agent Awake<\/title>/);
  assert.match(html, /id="claude-artifacts-manifest">\{"permissions": \["full-access", "menu-bar", "notifications"\]\}/);
  assert.equal((html.match(/<\/script>/g) || []).length, 2);
  assert.doesNotMatch(html, /<script[^>]+src=/);
  assert.doesNotMatch(html, /\/\*APP_(STYLE|SCRIPT)\*\//);
});

test('eingebettete Assets tragen die Paketversion', async () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const assets = await import('../src/app/generated/assets.js');
  assert.equal(assets.ASSET_VERSION, version);
  assert.ok(assets.HOOK_SCRIPT.includes(`AGENT_AWAKE_VERSION="${version}"`));
  assert.ok(assets.OPENCODE_PLUGIN.startsWith(`// agent-awake-version: ${version}\n`));
  assert.doesNotMatch(assets.HOOK_SCRIPT + assets.OPENCODE_PLUGIN, /__VERSION__/);
});
