/**
 * quiz.js — Het verloop van de oefening: noot kiezen, antwoord nakijken, score.
 */

import { midi, midiName, noteName, possibleAccidentals, samePitchClass, scientificName } from './notes.js';
import { settings, stats, save, pool } from './store.js';
import { drawStaff, clearStaff } from './staff.js';
import { clearKeys, showKey, isCompact } from './keyboard.js';
import { play } from './sound.js';
import { renderHardest } from './hardest.js';

const feedback = document.getElementById('fb');

const PRAISE = ['Goed!', 'Juist!', 'Prima!', 'Top!'];
const ACCIDENTAL_CHANCE = 0.45;
const MAX_COUNTED_SECONDS = 20; // langer nadenken telt niet mee in de gemiddelde tijd

let question = null; // { c: sleutel, d: stap, a: voorteken }
let startedAt = 0;
let busy = false;    // na een antwoord, tot de volgende vraag
let totals = newTotals();
let pending = 0;     // timer naar de volgende vraag
let hooks = {};      // { onQuestion(), onAnswer(ok) } van een modus die meekijkt (survival.js)

/** Laat een modus meekijken bij elke nieuwe vraag en elk antwoord; {} om te stoppen. */
export function setQuizHooks(newHooks) {
  hooks = newHooks;
}

function newTotals() {
  return { ok: 0, bad: 0, streak: 0, best: 0, time: 0, n: 0 };
}

export function setFeedback(text, className = '') {
  feedback.textContent = text;
  feedback.className = 'fb ' + className;
}

/**
 * Kies een noot uit de gekozen noten ({ c, d, a }), of null als er geen zijn.
 * Noten die je vaak fout had krijgen meer gewicht; dezelfde noot als
 * previous komt niet twee keer achter elkaar. Ook gebruikt door stream.js.
 */
export function pickNote(previous) {
  const notes = pool();
  if (!notes.length) return null;

  const weights = notes.map((note) => {
    if (previous && previous.c === note.c && previous.d === note.d && notes.length > 1) return 0;
    const record = stats[note.c + note.d] || { ok: 0, bad: 0 };
    return 1 + record.bad * 2 / (1 + record.ok * 0.5);
  });
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  let i = 0;
  while ((r -= weights[i]) > 0 && i < notes.length - 1) i++;

  return { ...notes[i], a: randomAccidental(notes[i].d) };
}

/** Een willekeurig kruis of mol voor stap d als die aan staan, anders 0. */
export function randomAccidental(d) {
  if (!settings.acc || Math.random() >= ACCIDENTAL_CHANCE) return 0;
  const options = possibleAccidentals(d);
  return options.length ? options[Math.floor(Math.random() * options.length)] : 0;
}

/** Is toets m goed voor deze noot? Op het compacte klavier telt alleen de naam. */
export function isRight(m, note) {
  const target = midi(note.d, note.a);
  return isCompact() ? samePitchClass(m, target) : m === target;
}

/** Houd per noot bij hoe vaak hij goed en fout ging (voor "Lastigste noten"). */
export function recordAnswer(note, ok) {
  const key = note.c + note.d;
  const record = stats[key] || (stats[key] = { ok: 0, bad: 0 });
  if (ok) record.ok++;
  else record.bad++;
  save();
  renderHardest();
}

/** Nieuwe vraag bij oefenen en de challenge. */
export function nextQuestion() {
  clearTimeout(pending);
  busy = false;
  setFeedback('');
  clearKeys();

  question = pickNote(question);
  if (!question) {
    clearStaff();
    setFeedback('Kies eerst een paar noten via Instellingen.');
    return;
  }
  startedAt = performance.now();
  drawStaff(question);
  hooks.onQuestion?.();
}

/** De tijd voor deze vraag is om: telt als fout. */
export function timeUp() {
  if (question && !busy) answer(false, null);
}

/** Een toets is ingedrukt, of een noot gehoord via de microfoon (dan zonder knop). */
export function handleKey(m, button) {
  if (!question || busy) {
    if (!settings.mic) play(m); // gewoon spelen tussen de vragen door
    return;
  }
  const ok = isRight(m, question);
  if (!ok) button?.classList.add('miss'); // geen knop bij een noot via de microfoon
  answer(ok, midiName(m, !isCompact()));
}

/** Tel een antwoord mee in de score (ook gebruikt door melody.js). */
export function tally(ok, seconds) {
  if (ok) {
    totals.ok++;
    totals.streak++;
    totals.best = Math.max(totals.best, totals.streak);
    if (seconds < MAX_COUNTED_SECONDS) {
      totals.time += seconds;
      totals.n++;
    }
  } else {
    totals.bad++;
    totals.streak = 0;
  }
  renderScore();
}

function answer(ok, chosenName) {
  busy = true;
  const seconds = (performance.now() - startedAt) / 1000;
  const name = noteName(question.d, question.a);
  tally(ok, seconds);

  if (ok) {
    setFeedback(`${PRAISE[totals.ok % PRAISE.length]} Dat is een ${name}.`, 'ok');
  } else {
    const full = isCompact() ? '' : ` (${scientificName(question.d, question.a)})`;
    setFeedback(`${chosenName ? `Jij koos ${chosenName}.` : 'Te laat!'} Dit is een ${name}${full}.`, 'bad');
  }

  const m = midi(question.d, question.a);
  drawStaff(question, ok ? 'ok' : 'bad');
  showKey(m);
  if (!settings.mic) play(m);
  recordAnswer(question, ok);
  pending = setTimeout(nextQuestion, ok ? 750 : 2000);
  hooks.onAnswer?.(ok); // na het plannen, zodat een modus de volgende vraag nog kan stoppen
}

/** Na een wijziging in de instellingen: nieuwe vraag als de huidige niet meer meedoet. */
export function refreshQuestion() {
  const stillInPool = question && pool().some((n) => n.c === question.c && n.d === question.d);
  if (!stillInPool) nextQuestion();
  else if (!busy) drawStaff(question);
}

export function renderScore() {
  document.getElementById('sOk').textContent = totals.ok;
  document.getElementById('sBad').textContent = totals.bad;
  document.getElementById('sStreak').textContent = totals.streak;
  document.getElementById('sTime').textContent = totals.n
    ? (totals.time / totals.n).toFixed(1).replace('.', ',') + ' s'
    : '–';
}

/** Stop met vragen (einde van de challenge); het laatste antwoord blijft staan. */
export function stopQuiz() {
  clearTimeout(pending);
  question = null;
}

/** De score van deze ronde: goed, fout, reeksen en reactietijd. */
export const getTotals = () => ({ ...totals });

export function resetScore() {
  totals = newTotals();
  renderScore();
}
