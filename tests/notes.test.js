import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INTERVALS, MIDDLE_C, intervalPairs, intervalSize, keyAccidental, spellTriad, triadType, midi, midiName, noteName, possibleAccidentals, samePitchClass, scientificName } from '../js/notes.js';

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

test('intervalgrootte telt beide noten mee', () => {
  assert.equal(intervalSize(MIDDLE_C, MIDDLE_C), 1);     // prime
  assert.equal(intervalSize(MIDDLE_C, MIDDLE_C + 2), 3); // C-E terts
  assert.equal(intervalSize(MIDDLE_C + 4, MIDDLE_C), 5); // G-C omlaag: kwint
  assert.equal(INTERVALS[intervalSize(MIDDLE_C, MIDDLE_C + 7) - 1], 'Octaaf');
});

test('intervalPairs: alleen gekozen groottes, binnen één sleutel', () => {
  const notes = [{ c: 'treble', d: 28 }, { c: 'treble', d: 30 }, { c: 'treble', d: 32 }, { c: 'bass', d: 30 }];
  const pairs = intervalPairs(notes, [3, 5]);
  assert.deepEqual(Object.keys(pairs).sort(), ['3', '5']);
  assert.equal(pairs[3].length, 2); // C-E en E-G in de vioolsleutel, niet met de bas-E
  assert.deepEqual(pairs[5].map(([l, h]) => [l.d, h.d]), [[28, 32]]);
  assert.deepEqual(intervalPairs(notes, [8]), {});
  assert.equal(intervalPairs(notes, [1])[1].length, 4); // prime: elke noot met zichzelf
});

test('voortekening: welke noten worden kruis of mol', () => {
  const F4 = MIDDLE_C + 3;
  const B4 = MIDDLE_C + 6;
  const E4 = MIDDLE_C + 2;
  assert.equal(keyAccidental(0, F4), 0);       // C groot: niets
  assert.equal(keyAccidental(1, F4), 1);       // G groot: Fis
  assert.equal(keyAccidental(1, F4 - 7), 1);   // ook in een ander octaaf
  assert.equal(keyAccidental(1, MIDDLE_C), 0); // maar C blijft C
  assert.equal(keyAccidental(2, MIDDLE_C), 1); // D groot: Cis
  assert.equal(keyAccidental(-1, B4), -1);     // F groot: Bes
  assert.equal(keyAccidental(-1, E4), 0);
  assert.equal(keyAccidental(-3, E4 + 3), -1); // Es groot: As
});

test('drieklanken op de witte toetsen: majeur, mineur, diminished', () => {
  const types = [0, 1, 2, 3, 4, 5, 6].map((i) => triadType(MIDDLE_C + i));
  assert.deepEqual(types, ['majeur', 'mineur', 'mineur', 'majeur', 'majeur', 'mineur', 'diminished']); // C d e F G a b°
  assert.equal(triadType(MIDDLE_C - 7), 'majeur'); // ook in een ander octaaf
});

test('drieklank spellen met kruizen en mollen', () => {
  const names = (notes) => notes.map((n) => noteName(n.d, n.a)).join('-');
  const D = MIDDLE_C + 1;
  assert.equal(names(spellTriad(D, 'majeur')), 'D-Fis-A');
  assert.equal(names(spellTriad(MIDDLE_C, 'mineur')), 'C-Es-G');
  assert.equal(names(spellTriad(MIDDLE_C + 6, 'diminished')), 'B-D-F'); // zonder voortekens
  assert.equal(names(spellTriad(MIDDLE_C + 6, 'majeur')), 'B-Dis-Fis');
  assert.equal(spellTriad(MIDDLE_C + 3, 'diminished'), null); // F-As-Ces: Ces doet niet mee
});
