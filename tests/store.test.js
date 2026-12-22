import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addRun, bestRun, settings, settingsKey } from '../js/store.js';

test('instellingen-sleutel: zelfde noten in andere volgorde is gelijk, kruizen en mollen of andere noten niet', () => {
  settings.on = { treble: true, bass: false };
  settings.sel.treble = [28, 29, 30];
  const key = settingsKey();
  settings.sel.treble = [30, 28, 29];
  assert.equal(settingsKey(), key);
  settings.acc = !settings.acc;
  assert.notEqual(settingsKey(), key);
  settings.acc = !settings.acc;
  settings.mic = !settings.mic; // klavier of microfoon maakt niet uit
  assert.equal(settingsKey(), key);
  settings.mic = !settings.mic;
  settings.on.bass = true; // bas-noten doen nu mee
  assert.notEqual(settingsKey(), key);
  settings.on.bass = false;
});

test('addRun geeft alleen eerdere pogingen met dezelfde instellingen, nieuwste eerst', () => {
  settings.sel.treble = [28];
  assert.deepEqual(addRun({ at: 1, ok: 5, bad: 0 }), []);
  settings.sel.treble = [29];
  addRun({ at: 2, ok: 9, bad: 0 });
  settings.sel.treble = [28];
  const earlier = addRun({ at: 3, ok: 7, bad: 1 });
  assert.deepEqual(earlier.map((r) => r.at), [1]);
  assert.deepEqual(addRun({ at: 4, ok: 1, bad: 1 }).map((r) => r.at), [3, 1]);
});

test('bestRun: meeste goed, bij gelijkspel minste fout (gemist telt mee)', () => {
  assert.equal(bestRun([]), null);
  const runs = [{ ok: 8, bad: 3 }, { ok: 10, bad: 4 }, { ok: 10, bad: 2 }];
  assert.equal(bestRun(runs), runs[2]);
  const tempo = [{ ok: 10, bad: 0, missed: 3 }, { ok: 10, bad: 2, missed: 0 }];
  assert.equal(bestRun(tempo), tempo[1]);
});

test('elk tempo heeft eigen pogingen, los van de challenge', () => {
  settings.sel.treble = [33];
  addRun({ at: 10, ok: 5, bad: 0 });
  addRun({ at: 11, ok: 5, bad: 0, missed: 0 }, { mode: 'tempo', bpm: 30 });
  assert.deepEqual(addRun({ at: 12, ok: 1, bad: 0, missed: 0 }, { mode: 'tempo', bpm: 40 }), []);
  assert.deepEqual(addRun({ at: 13, ok: 1, bad: 0, missed: 0 }, { mode: 'tempo', bpm: 30 }).map((r) => r.at), [11]);
});
