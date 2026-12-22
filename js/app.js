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
 *
 * Schermen: het startscherm (#home) met tegels per modus, en het
 * oefenscherm (#practice, adres eindigt op #oefenen). De instellingen
 * staan in een popup (#setup) die je opent via de tegel of de knop
 * Instellingen; statistiek en tips in een popup (#stats). Met de terugknop van de browser ga je terug naar het menu.
 */

import { resetStats, settings } from './store.js';
import { fitView } from './staff.js';
import { buildKeyboard, onKeyPress } from './keyboard.js';
import { handleKey, nextQuestion, renderScore, resetScore } from './quiz.js';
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

/** Toon het scherm dat bij het adres hoort. */
function showView() {
  const practicing = location.hash === '#oefenen';
  home.hidden = practicing;
  practice.hidden = !practicing;
  window.scrollTo(0, 0);
  // Pas tekenen als het oefenscherm zichtbaar is: het klavier meet de breedte.
  if (practicing) {
    fitView();
    buildKeyboard();
    nextQuestion();
  }
  setMic(settings.mic); // luistert alleen op het oefenscherm
}

function openSetup() {
  startButton.textContent = practice.hidden ? 'Start' : 'Klaar';
  setup.showModal();
}

document.getElementById('tilePractice').addEventListener('click', openSetup);
document.getElementById('openSetup').addEventListener('click', openSetup);
document.getElementById('openStats').addEventListener('click', () => document.getElementById('stats').showModal());
for (const button of document.querySelectorAll('dialog .close')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
document.getElementById('toHome').addEventListener('click', () => {
  // Kwam je via het menu binnen, dan terug in de geschiedenis; anders (bijv. na herladen) het adres vervangen.
  if (history.state?.fromHome) history.back();
  else {
    history.replaceState(null, '', location.pathname);
    showView();
  }
});

startButton.addEventListener('click', () => {
  setup.close();
  if (!practice.hidden) return;
  // Direct in de klik (niet via een event): Safari start de microfoon alleen tijdens een tik.
  history.pushState({ fromHome: true }, '', '#oefenen');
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
