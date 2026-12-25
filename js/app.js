/**
 * app.js — Startpunt: koppelt alle onderdelen aan elkaar en start de oefening.
 *
 * Overzicht van de bestanden:
 *   notes.js          noten, sleutels en namen (geen DOM)
 *   store.js          instellingen en statistiek in localStorage
 *   staff.js          de notenbalk tekenen
 *   keyboard.js       het pianoklavier
 *   sound.js          de pianotoon
 *   listen.js         noten herkennen via de microfoon
 *   quiz.js           vraag kiezen, antwoord nakijken, score
 *   hardest.js        lijstje met lastigste noten
 *   settings-view.js  kaarten en schakelaars om te kiezen wat je oefent
 *   challenge.js      aftelklok en resultaat van de rondes van één minuut
 *   stream.js         "Op tempo": noten die in een tempo voorbij schuiven
 *   melody.js         "Melodie lezen": een rijtje noten op volgorde spelen
 *   intervals.js      "Intervallen": de afstand tussen twee noten kiezen
 *   survival.js       "Overleven": drie levens en steeds minder tijd per noot
 *   chords.js         "Akkoorden": grondtoon en soort van een drieklank kiezen
 *
 * Schermen: het startscherm (#home) met tegels per modus, en het
 * oefenscherm (#practice). Het adres eindigt op de modus: #oefenen,
 * #melodie, #intervallen, #challenge of #tempo; alle modi gebruiken hetzelfde
 * scherm. De rondes van één minuut (challenge en tempo) krijgen de klasse
 * "timed" op body: klok in plaats van score. Melodie en tempo krijgen "wide":
 * een brede balk. Intervallen krijgt "answers": knoppen in plaats van het
 * klavier; Akkoorden krijgt daarbij ook "chords" (andere knoppen). Overleven
 * krijgt "survival": levens in plaats van score. De instellingen staan in een popup (#setup) die je opent
 * via de tegel of de knop Instellingen; statistiek en tips in een popup
 * (#stats). Met de terugknop van de browser ga je terug naar het menu.
 */

import { resetStats, settings } from './store.js';
import { fitView } from './staff.js';
import { buildKeyboard, onKeyPress } from './keyboard.js';
import { handleKey, nextQuestion, refreshQuestion, renderScore, resetScore, stopQuiz } from './quiz.js';
import { finishChallenge, startTimer, stopTimer } from './challenge.js';
import { finishStream, startStream, stopStream, streamKey } from './stream.js';
import { melodyKey, startMelody, stopMelody } from './melody.js';
import { nextInterval, stopIntervals } from './intervals.js';
import { startSurvival, stopSurvival } from './survival.js';
import { nextChord, stopChords } from './chords.js';
import { renderHardest } from './hardest.js';
import { initSettings, onSettingsChange, renderWarning, setMic } from './settings-view.js';

// Toetsen en gehoorde noten gaan naar de modus die speelt.
const KEY_HANDLERS = { tempo: streamKey, melodie: melodyKey };
onKeyPress((m, button) => (KEY_HANDLERS[currentMode()] ?? handleKey)(m, button));

// Andere noten of kruizen en mollen gekozen: de modus die speelt tekent opnieuw.
// (Tijdens challenge en tempo kun je de instellingen niet openen.)
onSettingsChange((kind) => {
  const mode = currentMode();
  if (mode === 'melodie') startMelody();
  else if (mode === 'intervallen') nextInterval();
  else if (mode === 'akkoorden') nextChord();
  else if (mode && !['intervals', 'keys', 'chords'].includes(kind)) {
    fitView();
    if (kind === 'acc') nextQuestion();
    else refreshQuestion();
  }
});

document.getElementById('reset').addEventListener('click', () => {
  resetStats();
  resetScore();
  renderHardest();
});

const home = document.getElementById('home');
const practice = document.getElementById('practice');
const setup = document.getElementById('setup');
const startButton = document.getElementById('start');
const result = document.getElementById('result');

const MODES = {
  oefenen: 'Oefenen',
  melodie: 'Melodie lezen',
  intervallen: 'Intervallen',
  akkoorden: 'Akkoorden',
  overleven: 'Overleven',
  challenge: '1 minuut challenge',
  tempo: 'Op tempo',
};
let chosenMode = 'oefenen'; // de aangetikte tegel, tot je op Start tikt

/** De modus uit het adres, of null op het startscherm. */
function currentMode() {
  const mode = location.hash.slice(1);
  return Object.hasOwn(MODES, mode) ? mode : null;
}

/** Toon het scherm dat bij het adres hoort; elke keer begint de score opnieuw. */
function showView() {
  const mode = currentMode();
  home.hidden = !!mode;
  practice.hidden = !mode;
  document.body.classList.toggle('timed', mode === 'challenge' || mode === 'tempo');
  document.body.classList.toggle('wide', mode === 'tempo' || mode === 'melodie');
  document.body.classList.toggle('answers', mode === 'intervallen' || mode === 'akkoorden');
  document.body.classList.toggle('chords', mode === 'akkoorden');
  document.body.classList.toggle('survival', mode === 'overleven');
  window.scrollTo(0, 0);
  stopTimer();
  stopStream();
  stopMelody();
  stopIntervals();
  stopSurvival();
  stopChords();
  // Pas tekenen als het oefenscherm zichtbaar is: het klavier en de brede balk meten de breedte.
  if (mode) {
    document.getElementById('modeTitle').textContent = MODES[mode];
    resetScore();
    buildKeyboard();
    if (mode === 'tempo') {
      stopQuiz();
      if (startStream()) startTimer(finishStream);
    } else if (mode === 'melodie') {
      stopQuiz();
      startMelody();
    } else if (mode === 'intervallen') {
      stopQuiz();
      nextInterval();
    } else if (mode === 'akkoorden') {
      stopQuiz();
      nextChord();
    } else {
      fitView();
      if (mode === 'overleven') startSurvival(); // vóór de eerste vraag: die start de klok
      nextQuestion();
      if (mode === 'challenge') startTimer(finishChallenge);
    }
  }
  setMic(settings.mic); // luistert alleen op het oefenscherm
}

function goHome() {
  // Kwam je via het menu binnen, dan terug in de geschiedenis; anders (bijv. na herladen) het adres vervangen.
  if (history.state?.fromHome) history.back();
  else {
    history.replaceState(null, '', location.pathname);
    showView();
  }
}

function openSetup() {
  startButton.textContent = practice.hidden ? 'Start' : 'Klaar';
  setup.dataset.mode = practice.hidden ? chosenMode : currentMode(); // opties die bij één modus horen
  renderWarning(); // bijvoorbeeld: bij Intervallen geen paar mogelijk
  setup.showModal();
}

for (const tile of document.querySelectorAll('.tile')) {
  tile.addEventListener('click', () => {
    chosenMode = tile.dataset.mode;
    openSetup();
  });
}
document.getElementById('openSetup').addEventListener('click', openSetup);
document.getElementById('openStats').addEventListener('click', () => document.getElementById('stats').showModal());
document.getElementById('openChordTips').addEventListener('click', () => document.getElementById('chordTips').showModal());
for (const button of document.querySelectorAll('dialog .close')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
document.getElementById('toHome').addEventListener('click', goHome);

// Resultaat van een ronde: nog een keer, of (ook met Esc) terug naar het menu.
document.getElementById('again').addEventListener('click', () => result.close('again'));
document.getElementById('resultHome').addEventListener('click', () => result.close('home'));
result.addEventListener('close', () => (result.returnValue === 'again' ? showView() : goHome()));

startButton.addEventListener('click', () => {
  setup.close();
  if (!practice.hidden) return;
  // Direct in de klik (niet via een event): Safari start de microfoon alleen tijdens een tik.
  history.pushState({ fromHome: true }, '', '#' + chosenMode);
  showView();
});

window.addEventListener('popstate', showView);

initSettings();
renderHardest();
renderScore();
showView();

// Service worker aanmelden, zodat de app ook offline opent (zie sw.js).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.error('Service worker', error));
}
