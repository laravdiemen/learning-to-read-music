/**
 * intervals.js — "Intervallen": twee noten op de balk, en jij kiest met
 * knoppen hoe groot de afstand is (prime tot octaaf). Geen klavier.
 *
 * Beide noten komen uit de gekozen noten, in dezelfde sleutel. Eerst wordt
 * een grootte gekozen (elke gekozen grootte even vaak), dan een paar noten
 * met die grootte. Kruizen en mollen veranderen de grootte niet.
 */

import { INTERVALS, intervalPairs, midi } from './notes.js';
import { settings, pool } from './store.js';
import { drawInterval, clearStaff, fitView } from './staff.js';
import { randomAccidental, setFeedback, tally } from './quiz.js';
import { ensureAudio, play } from './sound.js';

const answers = document.getElementById('ivAnswers');

const MELODIC_GAP_MS = 450; // tussen de twee tonen bij na elkaar afspelen
const NEXT_MS = { ok: 900, bad: 2200 };

let question = null; // { first, second, harmonic, size }
let startedAt = 0;
let busy = false;
let pending = 0;

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const name = (size) => INTERVALS[size - 1].toLowerCase();

/** De knoppen: alleen de gekozen intervallen, van klein naar groot. */
function renderAnswers() {
  answers.innerHTML = [...settings.iv].sort((a, b) => a - b)
    .map((size) => `<button data-size="${size}">${INTERVALS[size - 1]}</button>`)
    .join('');
}

/** Nieuwe vraag (en knoppen). Het oefenscherm moet al zichtbaar zijn. */
export function nextInterval() {
  clearTimeout(pending);
  busy = false;
  setFeedback('');
  renderAnswers();
  fitView();

  const pairs = intervalPairs(pool(), settings.iv);
  const sizes = Object.keys(pairs).map(Number);
  if (!sizes.length) {
    question = null;
    clearStaff();
    setFeedback('Met deze noten en intervallen kan geen interval gemaakt worden. Kies meer noten of andere intervallen via Instellingen.');
    return;
  }

  const size = pick(sizes);
  let [first, second] = pick(pairs[size]).map((note) => ({ ...note, a: randomAccidental(note.d) }));
  const harmonic = size > 1 && (settings.ivShow === 'harmonic' || (settings.ivShow === 'both' && Math.random() < 0.5));
  if (!harmonic && Math.random() < 0.5) [first, second] = [second, first]; // ook omlaag
  question = { first, second, harmonic, size };
  startedAt = performance.now();
  drawInterval(question);
}

export function stopIntervals() {
  clearTimeout(pending);
  question = null;
}

/** Laat het interval horen: na elkaar of samen, zoals het op de balk staat. */
function playInterval({ first, second, harmonic }) {
  play(midi(first.d, first.a));
  const playSecond = () => play(midi(second.d, second.a));
  if (harmonic) playSecond();
  else setTimeout(playSecond, MELODIC_GAP_MS);
}

function answer(size, button) {
  if (!question || busy) return;
  busy = true;
  const ok = size === question.size;
  tally(ok, (performance.now() - startedAt) / 1000);
  button.classList.add(ok ? 'hit' : 'miss');
  if (!ok) answers.querySelector(`[data-size="${question.size}"]`)?.classList.add('hit');
  setFeedback(ok ? `Goed! Het is een ${name(question.size)}.` : `Dit is een ${name(question.size)}, geen ${name(size)}.`, ok ? 'ok' : 'bad');
  drawInterval(question, ok ? 'ok' : 'bad');
  playInterval(question);
  pending = setTimeout(nextInterval, ok ? NEXT_MS.ok : NEXT_MS.bad);
}

answers.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  ensureAudio();
  answer(+button.dataset.size, button);
});
