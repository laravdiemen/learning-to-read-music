/**
 * survival.js — "Overleven": de vragen van oefenen, maar met 3 levens en een
 * klok per noot. Fout of te laat kost een leven; elke 10 goede noten wordt
 * de tijd per noot korter. Bij 0 levens is het afgelopen en zie je je score.
 *
 * Kijkt mee met quiz.js via setQuizHooks: bij elke vraag start de klok, bij
 * elk antwoord stopt hij.
 */

import { getTotals, setQuizHooks, stopQuiz, timeUp } from './quiz.js';
import { showResult } from './challenge.js';

const LIVES = 3;
const START_SECONDS = 6;
const FASTER_EVERY = 10;  // goede noten
const FASTER_BY = 0.85;   // tijd per noot keer dit
const MIN_SECONDS = 1.5;
const RESULT_DELAY_MS = 1500; // eerst het laatste antwoord laten zien

const livesView = document.getElementById('lives');
const bar = document.getElementById('countdown');

let lives = 0;
let timer = 0;
let pending = 0;

/** Tijd per noot na zoveel goede antwoorden. */
const secondsPerNote = (correct) => Math.max(MIN_SECONDS, START_SECONDS * FASTER_BY ** Math.floor(correct / FASTER_EVERY));

const seconds = (s) => s.toFixed(1).replace('.', ',') + ' s';

function renderLives() {
  livesView.innerHTML = Array.from({ length: LIVES }, (_, i) => `<span class="${i < lives ? '' : 'lost'}">♥</span>`).join('');
  livesView.setAttribute('aria-label', `${lives} van de ${LIVES} levens over`);
}

/** Het balkje loopt in de tijd per noot van vol naar leeg. */
function startBar(limit) {
  bar.style.transition = 'none';
  bar.style.width = '100%';
  bar.getBoundingClientRect(); // eerst vol tekenen, dan pas aflopen
  bar.style.transition = `width ${limit}s linear`;
  bar.style.width = '0%';
}

function stopBar() {
  bar.style.width = getComputedStyle(bar).width;
  bar.style.transition = 'none';
}

function onQuestion() {
  const limit = secondsPerNote(getTotals().ok);
  startBar(limit);
  clearTimeout(timer);
  timer = setTimeout(timeUp, limit * 1000);
}

function onAnswer(ok) {
  clearTimeout(timer);
  stopBar();
  if (ok) return;
  lives--;
  renderLives();
  if (lives > 0) return;
  stopQuiz(); // geen volgende vraag meer
  pending = setTimeout(finish, RESULT_DELAY_MS);
}

/** Start een ronde; app.js stelt daarna de eerste vraag. */
export function startSurvival() {
  stopSurvival();
  lives = LIVES;
  renderLives();
  setQuizHooks({ onQuestion, onAnswer });
}

export function stopSurvival() {
  clearTimeout(timer);
  clearTimeout(pending);
  stopBar();
  setQuizHooks({});
}

function finish() {
  stopSurvival();
  const { ok, best, time, n } = getTotals();
  const avg = n ? time / n : null;
  showResult({
    items: [
      [ok, 'goed'],
      [best, 'langste reeks goed'],
      [seconds(secondsPerNote(ok)), 'tijd per noot aan het eind'],
      [avg == null ? '–' : seconds(avg), 'gem. reactietijd'],
    ],
    run: { at: Date.now(), ok, bad: LIVES, avg },
    extra: { mode: 'overleven' },
    lastColumn: ['Gem. tijd', (r) => (r.avg == null ? '–' : seconds(r.avg))],
    title: 'Geen levens meer!',
    showBad: false,
  });
}
