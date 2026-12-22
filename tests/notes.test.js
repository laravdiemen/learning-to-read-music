import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIDDLE_C, midi, midiName, noteName, possibleAccidentals, samePitchClass, scientificName } from '../js/notes.js';

test('centrale C is MIDI 60', () => {
  assert.equal(midi(MIDDLE_C, 0), 60);
  assert.equal(midi(MIDDLE_C + 1, 1), 63); // Dis4
  assert.equal(midi(MIDDLE_C - 1, -1), 58); // Bes3
});

test('Nederlandse namen', () => {
  assert.equal(noteName(MIDDLE_C + 3, 1), 'Fis');
  assert.equal(noteName(MIDDLE_C + 2, -1), 'Es');
  assert.equal(noteName(MIDDLE_C + 5, -1), 'As');
  assert.equal(noteName(MIDDLE_C + 6, -1), 'Bes');
  assert.equal(scientificName(MIDDLE_C + 3, 1), 'F♯4');
  assert.equal(midiName(61, true), 'Cis4');
  assert.equal(midiName(61, false), 'Cis');
});

test('geen Eis, Bis, Ces of Fes', () => {
  assert.deepEqual(possibleAccidentals(MIDDLE_C), [1]);      // C: alleen Cis
  assert.deepEqual(possibleAccidentals(MIDDLE_C + 2), [-1]); // E: alleen Es
  assert.deepEqual(possibleAccidentals(MIDDLE_C + 1), [1, -1]);
});

test('zelfde toets ongeacht octaaf', () => {
  assert.ok(samePitchClass(60, 48));
  assert.ok(!samePitchClass(60, 61));
});
