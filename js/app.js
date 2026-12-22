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
 *   challenge.js      aftelklok en resultaat van de 1 minuut challenge
 *
 * Schermen: het startscherm (#home) met tegels per modus, en het
 * oefenscherm (#practice). Het adres eindigt op de modus: #oefenen of
 * #challenge; de challenge gebruikt hetzelfde scherm, met een klok erbij. De instellingen
 * staan in een popup (#setup) die je opent via de tegel of de knop
 * Instellingen; statistiek en tips in een popup (#stats). Met de terugknop van de browser ga je terug naar het menu.
 */

import { resetStats, settings } from './store.js';
import { fitView } from './staff.js';
import { buildKeyboard, onKeyPress } from './keyboard.js';
import { handleKey, nextQuestion, renderScore, resetScore } from './quiz.js';
import { startChallenge, stopChallenge } from './challenge.js';
import { renderHardest } from './hardest.js';
import { initSettings, setMic } from './settings-view.js';

onKeyPress(handleKey);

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

const MODES = { oefenen: 'Oefenen', challenge: '1 minuut challenge' };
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
  document.body.classList.toggle('challenge', mode === 'challenge');
  window.scrollTo(0, 0);
  stopChallenge();
  // Pas tekenen als het oefenscherm zichtbaar is: het klavier meet de breedte.
  if (mode) {
    document.getElementById('modeTitle').textContent = MODES[mode];
    resetScore();
    fitView();
    buildKeyboard();
    nextQuestion();
    if (mode === 'challenge') startChallenge();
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
for (const button of document.querySelectorAll('dialog .close')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
document.getElementById('toHome').addEventListener('click', goHome);

// Resultaat van de challenge: nog een keer, of (ook met Esc) terug naar het menu.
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
