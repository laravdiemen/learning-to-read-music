/**
 * notes.js — Alles over noten: namen, sleutels en toonhoogtes.
 *
 * Een noot is hier een "stap" (d): het aantal witte toetsen vanaf C0.
 * Dus d = octaaf * 7 + letter, met letter 0 = C, 1 = D, ... 6 = B.
 * De centrale C (C4) is d = 28.
 * Een voorteken (a) is +1 (kruis, ♯), -1 (mol, ♭) of 0.
 */

const LETTERS = 'CDEFGAB';
const SEMITONES = [0, 2, 4, 5, 7, 9, 11]; // halve tonen boven C per letter
const PITCH_CLASS_NAMES = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'Bes', 'B'];

export const MIDDLE_C = 28;

/**
 * De twee sleutels.
 * base:    de stap op de onderste lijn van de balk
 * min/max: welke noten je kunt kiezen
 * presets: snelkeuzes, als [naam, van, tot] of [naam, [losse stappen]]
 */
export const CLEFS = {
  treble: {
    name: 'Vioolsleutel',
    glyph: '𝄞',
    base: 30,
    min: 25,
    max: 42,
    presets: [
      ['Rond centrale C', 28, 32],
      ['Op de balk', 30, 38],
      ['Lijnen', [30, 32, 34, 36, 38]],
      ['Vakken', [31, 33, 35, 37]],
      ['Alles', 25, 42],
    ],
  },
  bass: {
    name: 'Bassleutel',
    glyph: '𝄢',
    base: 18,
    min: 14,
    max: 31,
    presets: [
      ['Rond centrale C', 24, 28],
      ['Op de balk', 18, 26],
      ['Lijnen', [18, 20, 22, 24, 26]],
      ['Vakken', [19, 21, 23, 25]],
      ['Alles', 14, 31],
    ],
  },
};

/** Alle gehele getallen van a tot en met b. */
export const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const octave = (d) => Math.floor(d / 7);

export const letter = (d) => LETTERS[d % 7];

/** MIDI-nummer van een noot (centrale C = 60). */
export const midi = (d, a) => 12 * (octave(d) + 1) + SEMITONES[d % 7] + a;

/** Nederlandse naam: C, Cis, Des, Es, As, ... */
export function noteName(d, a) {
  const index = d % 7;
  const name = LETTERS[index];
  if (a > 0) return name + 'is';
  if (a < 0) {
    if (index === 2) return 'Es';
    if (index === 5) return 'As';
    return name + 'es';
  }
  return name;
}

/** Wetenschappelijke naam: C4, F♯3, B♭2, ... */
export const scientificName = (d, a) => LETTERS[d % 7] + (a > 0 ? '♯' : a < 0 ? '♭' : '') + octave(d);

/** Naam van een toets op het klavier (MIDI), met of zonder octaafnummer. */
export function midiName(m, withOctave) {
  const name = PITCH_CLASS_NAMES[((m % 12) + 12) % 12];
  return withOctave ? name + (Math.floor(m / 12) - 1) : name;
}

/**
 * Welke voortekens bij deze noot passen: geen Eis/Bis (die zijn F en C)
 * en geen Ces/Fes (die zijn B en E).
 */
export function possibleAccidentals(d) {
  const index = d % 7;
  const options = [];
  if (index !== 2 && index !== 6) options.push(1);
  if (index !== 0 && index !== 3) options.push(-1);
  return options;
}

/** Zelfde toets, als je het octaaf negeert? */
export const samePitchClass = (m1, m2) => ((m1 - m2) % 12 + 12) % 12 === 0;

/** Namen van de intervallen op afstand: INTERVALS[grootte - 1], prime (1) tot octaaf (8). */
export const INTERVALS = ['Prime', 'Secunde', 'Terts', 'Kwart', 'Kwint', 'Sext', 'Septiem', 'Octaaf'];

/** Grootte van het interval tussen twee stappen: tel beide noten mee (C-E = terts = 3). */
export const intervalSize = (d1, d2) => Math.abs(d2 - d1) + 1;

/**
 * Alle paren noten (zelfde sleutel, laag dan hoog) uit notes ({ c, d }) met
 * een grootte uit sizes, gegroepeerd per grootte: { 3: [[laag, hoog], ...] }.
 * Een prime is dezelfde noot twee keer.
 */
export function intervalPairs(notes, sizes) {
  const pairs = {};
  for (const low of notes) {
    for (const high of notes) {
      if (low.c !== high.c || high.d < low.d) continue;
      const size = intervalSize(low.d, high.d);
      if (sizes.includes(size)) (pairs[size] ||= []).push([low, high]);
    }
  }
  return pairs;
}

/**
 * Toonsoorten voor de voortekening bij "Melodie lezen": [naam, aantal],
 * met aantal > 0 kruizen en < 0 mollen. Naam is de grote toonsoort.
 */
export const KEYS = [['C', 0], ['D', 2], ['Es', -3], ['F', -1], ['G', 1], ['A', 3], ['Bes', -2]]; // op volgorde van de toonladder

// Volgorde waarin kruizen en mollen in de voortekening komen, als letter (0 = C ... 6 = B).
export const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
export const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];  // B E A D G C F

/** Het voorteken dat de voortekening (aantal kruizen of mollen) aan stap d geeft. */
export function keyAccidental(count, d) {
  const index = d % 7;
  if (count > 0 && SHARP_ORDER.slice(0, count).includes(index)) return 1;
  if (count < 0 && FLAT_ORDER.slice(0, -count).includes(index)) return -1;
  return 0;
}

/** Soorten drieklanken bij "Akkoorden". */
export const CHORD_TYPES = ['majeur', 'mineur', 'diminished'];

/**
 * Soort van de drieklank in grondligging op stap d (witte toetsen): grote
 * terts (4 halve tonen) is majeur; kleine terts met reine kwint (7) mineur;
 * kleine terts met verminderde kwint (6) diminished.
 */
export function triadType(d) {
  const root = midi(d, 0);
  if (midi(d + 2, 0) - root === 4) return 'majeur';
  return midi(d + 4, 0) - root === 7 ? 'mineur' : 'diminished';
}

const TRIAD_SEMITONES = { majeur: [4, 7], mineur: [3, 7], diminished: [3, 6] }; // terts, kwint

/**
 * De drieklank van soort type op witte grondtoon d, met de kruizen of mollen
 * die nodig zijn: [{ d, a }, terts, kwint]. Null als er een rare noot nodig
 * is (Ces, Fes, Eis, Bis of een dubbel kruis/mol), zoals bij F diminished.
 */
export function spellTriad(d, type) {
  const root = midi(d, 0);
  const notes = [{ d, a: 0 }];
  const [third, fifth] = TRIAD_SEMITONES[type];
  for (const [step, semitones] of [[2, third], [4, fifth]]) {
    const a = root + semitones - midi(d + step, 0);
    if (a !== 0 && !possibleAccidentals(d + step).includes(a)) return null;
    notes.push({ d: d + step, a });
  }
  return notes;
}
