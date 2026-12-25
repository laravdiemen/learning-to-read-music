/**
 * chords.js — "Akkoorden": een drieklank in grondligging op de balk (drie
 * noten met steeds een terts ertussen), en jij kiest met twee rijen knoppen
 * de grondtoon (C t/m B) en de soort (majeur, mineur, diminished). Pas als
 * je beide hebt gekozen, wordt nagekeken. Geen klavier.
 *
 * De grondtoon komt uit de gekozen noten, op de witte toetsen. Zonder kruizen
 * en mollen volgt de soort daaruit (C, F en G majeur; D, E en A mineur; B
 * diminished). Met kruizen en mollen aan is de soort willekeurig en komen er
 * ♯ of ♭ bij de terts en kwint (D majeur = D–Fis–A).
 */

import { CHORD_TYPES, midi, noteName, spellTriad, triadType } from './notes.js';
import { pool, settings } from './store.js';
import { clearStaff, drawChord, fitView } from './staff.js';
import { setFeedback, tally } from './quiz.js';
import { ensureAudio, play } from './sound.js';

const answers = document.getElementById('chordAnswers');

const ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NEXT_MS = { ok: 1000, bad: 2400 };

let chord = null;   // { notes: [grondtoon, terts, kwint], root: 'C', type: 'majeur' }
let picked = {};    // { root, type }: wat je tot nu toe hebt gekozen
let startedAt = 0;
let busy = false;
let pending = 0;

const label = (type) => type[0].toUpperCase() + type.slice(1);

function renderAnswers() {
  const row = (name, values, text) => `
    <div class="chord-row" data-row="${name}">
      <span>${name === 'root' ? 'Grondtoon' : 'Soort'}</span>
      <div>${values.map((v) => `<button data-v="${v}" aria-pressed="false">${text(v)}</button>`).join('')}</div>
    </div>`;
  answers.innerHTML = row('root', ROOTS, (v) => v) + row('type', CHORD_TYPES, label);
}

/** Nieuw akkoord. Het oefenscherm moet al zichtbaar zijn. */
export function nextChord() {
  clearTimeout(pending);
  busy = false;
  picked = {};
  setFeedback('');
  renderAnswers();
  fitView(undefined, 4); // de kwint staat 4 stappen boven de grondtoon

  const roots = pool();
  if (!roots.length) {
    chord = null;
    clearStaff();
    setFeedback('Kies eerst een paar noten via Instellingen.');
    return;
  }
  const { c, d } = roots[Math.floor(Math.random() * roots.length)];
  // Met kruizen en mollen: een willekeurige soort die zonder rare noten kan (dus niet F diminished).
  const types = settings.chordAcc ? CHORD_TYPES.filter((t) => spellTriad(d, t)) : [triadType(d)];
  const type = types[Math.floor(Math.random() * types.length)];
  chord = {
    notes: spellTriad(d, type).map((note) => ({ ...note, c })),
    root: noteName(d, 0),
    type,
  };
  startedAt = performance.now();
  drawChord(chord.notes);
}

export function stopChords() {
  clearTimeout(pending);
  chord = null;
}

const chordName = (root, type) => `${root} ${type}`;

function check() {
  busy = true;
  const ok = picked.root === chord.root && picked.type === chord.type;
  tally(ok, (performance.now() - startedAt) / 1000);

  // Per rij: jouw keuze groen of rood, en bij fout de juiste groen.
  for (const [row, right] of [['root', chord.root], ['type', chord.type]]) {
    const group = answers.querySelector(`[data-row="${row}"]`);
    group.querySelector(`[data-v="${picked[row]}"]`).classList.add(picked[row] === right ? 'hit' : 'miss');
    group.querySelector(`[data-v="${right}"]`).classList.add('hit');
  }

  const spelled = chord.notes.map((n) => noteName(n.d, n.a)).join('–');
  setFeedback(ok
    ? `Goed! ${chordName(chord.root, chord.type)} (${spelled}).`
    : `Dit is ${chordName(chord.root, chord.type)} (${spelled}), geen ${chordName(picked.root, picked.type)}.`, ok ? 'ok' : 'bad');
  drawChord(chord.notes, ok ? 'ok' : 'bad');
  for (const note of chord.notes) play(midi(note.d, note.a));
  pending = setTimeout(nextChord, ok ? NEXT_MS.ok : NEXT_MS.bad);
}

answers.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button || !chord || busy) return;
  ensureAudio();
  const row = button.closest('[data-row]');
  for (const other of row.querySelectorAll('button')) other.setAttribute('aria-pressed', String(other === button));
  picked[row.dataset.row] = button.dataset.v;
  if (picked.root && picked.type) check();
});
