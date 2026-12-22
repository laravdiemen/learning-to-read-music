/**
 * challenge.js — De 1 minuut challenge: een aftelklok en het resultaat aan het eind.
 *
 * De vragen zelf komen uit quiz.js, net als bij oefenen. Deze module telt
 * alleen af, stopt de quiz als de tijd om is en toont de score in een popup,
 * samen met je record en vorige pogingen met dezelfde instellingen.
 */

import { getTotals, stopQuiz } from './quiz.js';
import { addRun, bestRun, isBetter } from './store.js';

export const CHALLENGE_SECONDS = 60;

const clock = document.getElementById('timer');
const result = document.getElementById('result');

let endsAt = 0;
let ticker = 0;

const RECENT_RUNS = 5;

const seconds = (avg) => (avg == null ? '–' : avg.toFixed(1).replace('.', ',') + ' s');
const date = (at) => new Date(at).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const format = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function tick() {
  const left = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
  clock.textContent = format(left);
  clock.classList.toggle('low', left <= 10);
  if (left === 0) finish();
}

/** Start de klok; de quiz zelf start app.js. */
export function startChallenge() {
  stopChallenge();
  endsAt = performance.now() + CHALLENGE_SECONDS * 1000;
  tick();
  ticker = setInterval(tick, 200);
}

/** Klok stoppen zonder resultaat (bijvoorbeeld terug naar het menu). */
export function stopChallenge() {
  clearInterval(ticker);
}

function finish() {
  stopChallenge();
  stopQuiz();
  const { ok, bad, best, time, n } = getTotals();
  const answered = ok + bad;
  const items = [
    [ok, 'goed'],
    [bad, 'fout'],
    [answered ? Math.round((ok / answered) * 100) + '%' : '–', 'score'],
    [seconds(n ? time / n : null), 'gem. reactietijd'],
    [best, 'langste reeks goed'],
  ];
  document.getElementById('resultGrid').innerHTML = items
    .map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`)
    .join('');
  renderHistory({ at: Date.now(), ok, bad, avg: n ? time / n : null });
  result.returnValue = ''; // Esc laat de vorige waarde staan
  result.showModal();
}

/** Bewaar de poging en toon het record en de vorige pogingen met dezelfde instellingen. */
function renderHistory(run) {
  const earlier = addRun(run);
  const record = bestRun(earlier);
  const message = document.getElementById('resultRecord');
  message.classList.toggle('new', !!record && isBetter(run, record));
  message.textContent = !record
    ? 'Je eerste poging met deze instellingen. Speel nog een keer om je record te verbeteren.'
    : isBetter(run, record)
      ? `Nieuw record! Je vorige record was ${record.ok} goed.`
      : `Je record met deze instellingen: ${record.ok} goed en ${record.bad} fout (${date(record.at)}).`;

  const recent = earlier.slice(0, RECENT_RUNS);
  document.getElementById('resultHistory').innerHTML = recent.length
    ? `<h3>Vorige pogingen</h3>
      <table>
        <thead><tr><th>Wanneer</th><th>Goed</th><th>Fout</th><th>Gem. tijd</th></tr></thead>
        <tbody>${recent.map((r) => `<tr><td>${date(r.at)}</td><td>${r.ok}</td><td>${r.bad}</td><td>${seconds(r.avg)}</td></tr>`).join('')}</tbody>
      </table>`
    : '';
}
