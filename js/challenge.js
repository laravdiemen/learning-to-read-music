/**
 * challenge.js — Alles voor de rondes van één minuut (de 1 minuut challenge
 * en "Op tempo"): de aftelklok en het resultaat aan het eind, met je record
 * en vorige pogingen met dezelfde instellingen.
 *
 * De challenge gebruikt de vragen uit quiz.js; "Op tempo" zit in stream.js.
 */

import { getTotals, stopQuiz } from './quiz.js';
import { addRun, bestRun, isBetter } from './store.js';

export const ROUND_SECONDS = 60;
const RECENT_RUNS = 5;

const clock = document.getElementById('timer');
const result = document.getElementById('result');

let endsAt = 0;
let ticker = 0;

const seconds = (avg) => (avg == null ? '–' : avg.toFixed(1).replace('.', ',') + ' s');
const date = (at) => new Date(at).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const format = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Start de klok; onEnd wordt aangeroepen als de minuut om is. */
export function startTimer(onEnd) {
  stopTimer();
  endsAt = performance.now() + ROUND_SECONDS * 1000;
  const tick = () => {
    const left = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
    clock.textContent = format(left);
    clock.classList.toggle('low', left <= 10);
    if (left === 0) {
      stopTimer();
      onEnd();
    }
  };
  tick();
  ticker = setInterval(tick, 200);
}

/** Klok stoppen zonder resultaat (bijvoorbeeld terug naar het menu). */
export function stopTimer() {
  clearInterval(ticker);
}

/** Einde van de 1 minuut challenge. */
export function finishChallenge() {
  stopQuiz();
  const { ok, bad, best, time, n } = getTotals();
  const answered = ok + bad;
  const avg = n ? time / n : null;
  showResult({
    items: [
      [ok, 'goed'],
      [bad, 'fout'],
      [answered ? Math.round((ok / answered) * 100) + '%' : '–', 'score'],
      [seconds(avg), 'gem. reactietijd'],
      [best, 'langste reeks goed'],
    ],
    run: { at: Date.now(), ok, bad, avg },
    lastColumn: ['Gem. tijd', (r) => seconds(r.avg)],
  });
}

/**
 * Toon het resultaat van een ronde en bewaar de poging.
 * items:      [waarde, label] voor de vakjes bovenaan
 * run:        de poging om te bewaren ({ at, ok, bad, ... })
 * extra:      scheidt de modi bij het vergelijken (zie settingsKey)
 * lastColumn: [kop, waarde(poging)] voor de laatste kolom van de tabel
 * title:      kop van de popup
 * showBad:    false als het aantal fout niets zegt (bij Overleven altijd 3)
 */
export function showResult({ items, run, extra, lastColumn, title = 'Tijd is om!', showBad = true }) {
  document.getElementById('resultTitle').textContent = title;
  document.getElementById('resultGrid').innerHTML = items
    .map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`)
    .join('');

  const earlier = addRun(run, extra);
  const record = bestRun(earlier);
  const message = document.getElementById('resultRecord');
  message.classList.toggle('new', !!record && isBetter(run, record));
  message.textContent = !record
    ? 'Je eerste poging met deze instellingen. Speel nog een keer om je record te verbeteren.'
    : isBetter(run, record)
      ? `Nieuw record! Je vorige record was ${record.ok} goed.`
      : `Je record met deze instellingen: ${record.ok} goed${showBad ? ` en ${record.bad} fout` : ''} (${date(record.at)}).`;

  const recent = earlier.slice(0, RECENT_RUNS);
  const [heading, value] = lastColumn;
  document.getElementById('resultHistory').innerHTML = recent.length
    ? `<h3>Vorige pogingen</h3>
      <table>
        <thead><tr><th>Wanneer</th><th>Goed</th>${showBad ? '<th>Fout</th>' : ''}<th>${heading}</th></tr></thead>
        <tbody>${recent.map((r) => `<tr><td>${date(r.at)}</td><td>${r.ok}</td>${showBad ? `<td>${r.bad}</td>` : ''}<td>${value(r)}</td></tr>`).join('')}</tbody>
      </table>`
    : '';

  result.returnValue = ''; // Esc laat de vorige waarde staan
  result.showModal();
}
