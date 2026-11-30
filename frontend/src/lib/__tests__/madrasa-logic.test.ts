/**
 * Pure-logic tests for Madrasa mode (lib/madrasa.ts). Self-running:
 *
 *   npx esbuild src/lib/__tests__/madrasa-logic.test.ts --bundle --platform=node \
 *     --outfile=<tmp>/madrasa-tests.cjs && node <tmp>/madrasa-tests.cjs
 *
 * Exits non-zero on the first failure.
 */
import assert from 'node:assert/strict';
import { ISLAMIC_KEYS, madrasaChecked, madrasaPayload, madrasaState } from '../madrasa';
import { MODULE_REGISTRY } from '../modules';

let passed = 0;
function test(name: string, fn: () => void) {
  try { fn(); passed += 1; } catch (e) { console.error(`FAIL: ${name}`); console.error(e); process.exit(1); }
}

const mk = (on: Record<string, boolean>, entitled: Record<string, boolean> = {}) =>
  MODULE_REGISTRY.map((m) => ({ key: m.key as string, switchedOn: on[m.key] ?? false, entitled: entitled[m.key] ?? true }));

test('group membership comes from the registry', () => {
  assert.deepEqual(ISLAMIC_KEYS, ['islamic.donations', 'islamic.character', 'islamic.hifz']);
});
test('none on', () => {
  const s = madrasaState(mk({}));
  assert.deepEqual(s, { kind: 'none', on: 0, total: 3 });
  assert.equal(madrasaChecked(s), false);
});
test('partial: 2 of 3', () => {
  const s = madrasaState(mk({ 'islamic.donations': true, 'islamic.hifz': true }));
  assert.deepEqual(s, { kind: 'some', on: 2, total: 3 });
  assert.equal(madrasaChecked(s), false);
});
test('all on', () => {
  const s = madrasaState(mk({ 'islamic.donations': true, 'islamic.character': true, 'islamic.hifz': true }));
  assert.equal(s.kind, 'all');
  assert.equal(madrasaChecked(s), true);
});
test('non-islamic modules do not count', () => {
  const s = madrasaState(mk({ mailbox: true, appointments: true }));
  assert.equal(s.kind, 'none');
});
test('entitlement filtering: only entitled modules count', () => {
  const ent = { 'islamic.hifz': false };
  const s = madrasaState(mk({ 'islamic.donations': true, 'islamic.character': true }, ent));
  assert.deepEqual(s, { kind: 'all', on: 2, total: 2 });
});
test('super admin controls every module regardless of plan', () => {
  const ent = { 'islamic.hifz': false };
  const s = madrasaState(mk({ 'islamic.donations': true, 'islamic.character': true }, ent), true);
  assert.deepEqual(s, { kind: 'some', on: 2, total: 3 });
});
test('nothing entitled → unavailable', () => {
  const s = madrasaState(mk({}, { 'islamic.donations': false, 'islamic.character': false, 'islamic.hifz': false }));
  assert.equal(s.kind, 'unavailable');
});
test('ON payload: entitled islamic keys only, one object', () => {
  const p = madrasaPayload(mk({}, { 'islamic.character': false }), true);
  assert.deepEqual(p, { 'islamic.donations': true, 'islamic.hifz': true });
});
test('ON payload for super admin includes every islamic key', () => {
  const p = madrasaPayload(mk({}, { 'islamic.character': false }), true, true);
  assert.deepEqual(p, { 'islamic.donations': true, 'islamic.character': true, 'islamic.hifz': true });
});
test('OFF payload sets islamic keys false and leaves others out', () => {
  const p = madrasaPayload(mk({ 'islamic.donations': true, mailbox: true }), false);
  assert.deepEqual(p, { 'islamic.donations': false, 'islamic.character': false, 'islamic.hifz': false });
});
test('OFF payload also clears a switched-on module the plan no longer includes', () => {
  const p = madrasaPayload(mk({ 'islamic.hifz': true }, { 'islamic.hifz': false, 'islamic.character': false }), false);
  assert.deepEqual(p, { 'islamic.donations': false, 'islamic.hifz': false });
});

console.log(`madrasa-logic: ${passed} tests passed`);
