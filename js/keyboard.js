/**
 * keyboard.js — Het pianoklavier.
 *
 * Het klavier toont alle octaven van de gekozen noten. Past dat niet op het
 * scherm (toetsen smaller dan MIN_KEY_WIDTH), dan zie je één octaaf en telt
 * alleen de naam van de toets ("compacte" modus).
 */

import { letter, midi, noteName, octave, samePitchClass, scientificName } from './notes.js';
import { pool, settings } from './store.js';
import { ensureAudio } from './sound.js';

const MIN_KEY_WIDTH = 30;

const wrap = document.getElementById('kbWrap');
const keyboardWidth = document.getElementById('kbw');
const keyboard = document.getElementById('kb');
const hint = document.getElementById('hint');

let compact = false;
let signature = ''; // om niet onnodig opnieuw te tekenen

export const isCompact = () => compact;

export function buildKeyboard() {
  const notes = pool();
  let low = 21;  // C3
  let high = 34; // B4
  if (notes.length) {
    low = octave(Math.min(...notes.map((n) => n.d))) * 7;
    high = octave(Math.max(...notes.map((n) => n.d))) * 7 + 6;
  }

  // Bij luisteren is het klavier verborgen (breedte 0) en telt het octaaf wel.
  compact = !settings.mic && wrap.clientWidth / (high - low + 1) < MIN_KEY_WIDTH;
  if (compact) {
    low = 28;
    high = 34;
  }

  hint.textContent = settings.mic
    ? 'Speel de noot op je piano, in de juiste octaaf. De microfoon luistert mee.'
    : compact
      ? 'Klein scherm: je ziet één octaaf, dus alleen de naam van de toets telt.'
      : 'Klik op de juiste toets op het klavier, in de juiste octaaf. Het rode stipje is de centrale C.';

  const newSignature = `${low}-${high}-${compact}`;
  if (newSignature === signature) return;
  signature = newSignature;

  const whiteKeys = high - low + 1;
  let html = '';
  for (let d = low, x = 0; d <= high; d++, x++) {
    const index = d % 7;
    const m = midi(d, 0);
    const middleC = m === 60 && !compact;
    const label = !compact && index === 0 ? 'C' + octave(d) : '';
    html += `<button class="w${middleC ? ' mc' : ''}" data-m="${m}" aria-label="${compact ? letter(d) : scientificName(d, 0)}">${label}</button>`;

    // Zwarte toets rechts van deze witte, behalve na E en B
    if (index !== 2 && index !== 6 && d < high) {
      html += `<button class="b" data-m="${m + 1}" style="left:${(x + 1) / whiteKeys * 100}%;width:${62 / whiteKeys}%" aria-label="${compact ? noteName(d, 1) : scientificName(d, 1)}"></button>`;
    }
  }

  keyboard.innerHTML = html;
  keyboard.classList.toggle('compact', compact);
  keyboardWidth.style.setProperty('--max', (compact ? 7 * 64 : whiteKeys * 64) + 'px');
}

export function clearKeys() {
  for (const key of keyboard.querySelectorAll('.hit, .miss')) key.classList.remove('hit', 'miss');
}

/** Kleurt de toets van de juiste noot groen. */
export function showKey(m) {
  const key = compact
    ? [...keyboard.children].find((k) => samePitchClass(+k.dataset.m, m))
    : keyboard.querySelector(`[data-m="${m}"]`);
  key?.classList.add('hit');
}

let handler = () => {};

/** Een toets of een via de microfoon gehoorde noot (dan zonder knop) doorgeven. */
export const pressKey = (m, button = null) => handler(m, button);

/** handler(m, knop) wordt aangeroepen bij elke tik op een toets en elke gehoorde noot. */
export function onKeyPress(newHandler) {
  handler = newHandler;
  // Geluid alvast aanzetten bij de eerste aanraking (browsers eisen een gebaar).
  keyboard.addEventListener('pointerdown', ensureAudio, { passive: true });
  keyboard.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    ensureAudio();
    pressKey(+button.dataset.m, button);
  });
}

new ResizeObserver(() => buildKeyboard()).observe(wrap);
