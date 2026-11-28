import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig, serializeConfig } from '../../src/lib/config.js';

test('Standardwerte', () => {
  assert.deepEqual(DEFAULT_CONFIG, {
    paused: false, keepDisplayOn: false, inactivityTimeoutMinutes: 30, onlyOnAC: false, notifications: false,
  });
});
test('normalizeConfig füllt Standardwerte und begrenzt Timeout', () => {
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
  assert.equal(normalizeConfig({ inactivityTimeoutMinutes: 1 }).inactivityTimeoutMinutes, 5);
  assert.equal(normalizeConfig({ inactivityTimeoutMinutes: '999' }).inactivityTimeoutMinutes, 240);
  assert.equal(normalizeConfig({ inactivityTimeoutMinutes: 12.6 }).inactivityTimeoutMinutes, 13);
  for (const junk of ['abc', '', null]) {
    assert.equal(normalizeConfig({ inactivityTimeoutMinutes: junk }).inactivityTimeoutMinutes, 30);
  }
  assert.equal(normalizeConfig({ paused: 'yes' }).paused, false);
});
test('serializeConfig ist vom Skript lesbar (eine Ebene, "key": value)', () => {
  assert.match(serializeConfig({ paused: true }), /"paused": true/);
  assert.ok(serializeConfig({}).endsWith('}\n'));
});
