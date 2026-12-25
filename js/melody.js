/**
 * melody.js — "Melodie lezen": een rijtje noten naast elkaar op een brede
 * balk, dat je op volgorde speelt in je eigen tempo. De noot die aan de beurt
 * is, is blauw; goed wordt groen, fout rood, en daarna is de volgende aan
 * de beurt. Na de laatste noot komt een nieuw rijtje.
 *
 * Elk rijtje krijgt een van de gekozen toonsoorten. De voortekening staat
 * vooraan op de balk; de noten zelf staan er zonder ♯ of ♭, maar een F in
 * G groot speel je als Fis, net als in echte bladmuziek.
 */

import { KEYS, keyAccidental, midi, midiName, noteName } from './notes.js';
import { settings } from './store.js';
import { fitView, noteSvg, signatureEnd, signatureSvg, staffSvg, wideWidth } from './staff.js';
import { clearKeys, isCompact, showKey } from './keyboard.js';
import { isRight, pickNote, recordAnswer, setFeedback, tally } from './quiz.js';
import { play } from './sound.js';

const svg = document.getElementById('staff');

const SPACING = 60;      // afstand tussen de noten
const FIRST_X = 100;     // eerste noot, net rechts van de sleutels (zonder voortekening)
const AFTER_SIGNATURE = 34; // ruimte tussen de voortekening en de eerste noot
const MAX_NOTES = 8;
const NEXT_ROW_MS = 700; // even kijken naar het laatste antwoord, dan een nieuw rijtje
const KEY_FLASH_MS = 600;

let notes = []; // het rijtje: { c, d, a, fromKey, el }; fromKey: het voorteken komt uit de voortekening
let index = 0;  // welke noot aan de beurt is
let noteStartedAt = 0;
let pending = 0;
let flash = 0;

/** Een nieuw rijtje, zo lang als op de balk past. Het oefenscherm moet al zichtbaar zijn. */
export function startMelody() {
  stopMelody();
  setFeedback('');
  clearKeys();
  if (!pickNote(null)) {
    svg.innerHTML = '';
    setFeedback('Kies eerst een paar noten via Instellingen.');
    return;
  }

  const [, keyCount] = KEYS.find(([name]) => name === settings.keys[Math.floor(Math.random() * settings.keys.length)]);
  const firstX = Math.max(FIRST_X, signatureEnd(keyCount) + AFTER_SIGNATURE);
  const width = wideWidth();
  fitView(width);
  const count = Math.max(2, Math.min(MAX_NOTES, Math.floor((width - firstX - 20) / SPACING) + 1));
  notes = [];
  for (let i = 0; i < count; i++) {
    const note = pickNote(notes.at(-1));
    // Met een voortekening bepaalt die het voorteken (geen losse ♯ en ♭ erbij).
    notes.push(keyCount ? { ...note, a: keyAccidental(keyCount, note.d), fromKey: true } : note);
  }

  svg.innerHTML = staffSvg() + signatureSvg(keyCount) + notes
    .map((note, i) => `<g class="sn${i === 0 ? ' cur' : ''}">${noteSvg(note.fromKey ? { ...note, a: 0 } : note, firstX + i * SPACING)}</g>`)
    .join('');
  svg.querySelectorAll('.sn').forEach((el, i) => { notes[i].el = el; });
  index = 0;
  noteStartedAt = performance.now();
}

/** Stoppen: er is geen noot meer aan de beurt. */
export function stopMelody() {
  clearTimeout(pending);
  index = notes.length;
}

/** Een toets of een gehoorde noot tijdens "Melodie lezen". */
export function melodyKey(m, button) {
  if (!settings.mic) play(m); // speel wat je aanraakt, net als een piano
  const note = notes[index];
  if (!note) return;

  const ok = isRight(m, note);
  clearKeys();
  clearTimeout(flash);
  if (ok) {
    button?.classList.add('hit');
    setFeedback(`Goed: ${noteName(note.d, note.a)}.`, 'ok');
  } else {
    button?.classList.add('miss'); // geen knop bij een noot via de microfoon
    showKey(midi(note.d, note.a));
    // Witte toets gespeeld terwijl de voortekening er een kruis of mol van maakt?
    const forgotKey = note.fromKey && note.a && isRight(m, { ...note, a: 0 });
    setFeedback(forgotKey
      ? `Let op de voortekening: ${noteName(note.d, 0)} wordt ${noteName(note.d, note.a)}.`
      : `Jij koos ${midiName(m, !isCompact())}. Dit was een ${noteName(note.d, note.a)}.`, 'bad');
  }
  flash = setTimeout(clearKeys, KEY_FLASH_MS);

  note.el.setAttribute('class', `sn ${ok ? 'ok' : 'bad'}`);
  recordAnswer(note, ok);
  tally(ok, (performance.now() - noteStartedAt) / 1000);

  index++;
  noteStartedAt = performance.now();
  if (notes[index]) notes[index].el.classList.add('cur');
  else pending = setTimeout(startMelody, NEXT_ROW_MS);
}
