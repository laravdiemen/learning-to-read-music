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
 */

import { resetStats } from './store.js';
import { fitView } from './staff.js';
import { buildKeyboard, onKeyPress } from './keyboard.js';
import { handleKey, nextQuestion, renderScore, resetScore } from './quiz.js';
import { renderHardest } from './hardest.js';
import { initSettings } from './settings-view.js';

onKeyPress(handleKey);

document.getElementById('reset').addEventListener('click', () => {
  resetStats();
  resetScore();
  renderHardest();
});

initSettings();
renderHardest();
renderScore();
fitView();
buildKeyboard();
nextQuestion();

// Service worker aanmelden, zodat de app ook offline opent (zie sw.js).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.error('Service worker', error));
}
