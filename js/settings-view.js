/**
 * settings-view.js — De kaarten per sleutel (welke noten oefen je) en de
 * schakelaars voor kruizen/mollen, geluid en luisteren via de microfoon.
 */

import { CLEFS, INTERVALS, KEYS, MIDDLE_C, intervalPairs, noteName, octave, range } from './notes.js';
import { settings, save, pool, TEMPOS } from './store.js';
import { buildKeyboard, pressKey } from './keyboard.js';
import { startListening, stopListening } from './listen.js';
import { ensureAudio } from './sound.js';

const cards = document.getElementById('cards');
const warning = document.getElementById('warn');

function renderCards() {
  cards.innerHTML = Object.entries(CLEFS).map(([clef, info]) => `
    <div class="card${settings.on[clef] ? '' : ' off'}" data-c="${clef}">
      <div class="ch">
        <h3><span aria-hidden="true">${info.glyph}</span>${info.name}</h3>
        <label class="sw"><input type="checkbox" data-on="${clef}" ${settings.on[clef] ? 'checked' : ''} aria-label="${info.name} gebruiken"><i></i></label>
      </div>
      <div class="pre">
        ${info.presets.map(([name], i) => `<button data-p="${i}">${name}</button>`).join('')}
        <button data-p="none">Geen</button>
      </div>
      <div class="chips">
        ${range(info.min, info.max).map((d) => `<button data-d="${d}" aria-pressed="${settings.sel[clef].includes(d)}">${noteName(d, 0)}<small>${d === MIDDLE_C ? 'centr. C' : octave(d)}</small></button>`).join('')}
      </div>
    </div>`).join('');
  renderWarning();
}

/** Waarschuwing en een uitgeschakelde Start-knop als er niets te oefenen valt. */
export function renderWarning() {
  const intervals = document.getElementById('setup').dataset.mode === 'intervallen';
  const message = !pool().length
    ? 'Er staan geen noten aan: zet een sleutel aan en kies minstens één noot.'
    : intervals && !Object.keys(intervalPairs(pool(), settings.iv)).length
      ? 'Met deze noten en intervallen kan geen interval gemaakt worden: kies meer noten (in dezelfde sleutel) of andere intervallen.'
      : '';
  warning.textContent = message;
  document.getElementById('start').disabled = !!message;
}

/**
 * Een rij knoppen om uit te kiezen. options: [waarde, label]; isOn(waarde)
 * bepaalt welke ingedrukt zijn, pick(waarde) verwerkt een tik.
 */
function buttonGroup(id, options, isOn, pick) {
  const group = document.getElementById(id);
  const render = () => {
    group.innerHTML = options.map(([value, label]) => `<button data-v="${value}" aria-pressed="${isOn(value)}">${label}</button>`).join('');
  };
  render();
  group.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    pick(options.find(([value]) => String(value) === button.dataset.v)[0]);
    save();
    render();
  });
}

let onChange = () => {};

/**
 * handler(kind) na elke wijziging in de noten ('notes'), kruizen en mollen
 * ('acc'), de intervallen ('intervals'), de toonsoorten ('keys') of de
 * akkoorden ('chords'). app.js
 * laat de modus die speelt opnieuw tekenen.
 */
export function onSettingsChange(handler) {
  onChange = handler;
}

/** De gekozen noten zijn veranderd: alles wat ervan afhangt bijwerken. */
function notesChanged() {
  save();
  renderWarning();
  buildKeyboard();
  onChange('notes');
}

function toggleNote(clef, d, button) {
  const selected = settings.sel[clef];
  const index = selected.indexOf(d);
  if (index >= 0) selected.splice(index, 1);
  else selected.push(d);
  button.setAttribute('aria-pressed', String(index < 0));

  // Een noot aanzetten in een uitgeschakelde sleutel zet de sleutel aan.
  if (index < 0 && !settings.on[clef]) {
    settings.on[clef] = true;
    renderCards();
  }
  notesChanged();
}

function applyPreset(clef, preset) {
  if (preset === 'none') {
    settings.sel[clef] = [];
  } else {
    const [, from, to] = CLEFS[clef].presets[preset];
    settings.sel[clef] = Array.isArray(from) ? [...from] : range(from, to);
    settings.on[clef] = true;
  }
  renderCards();
  notesChanged();
}

export function initSettings() {
  renderCards();

  cards.addEventListener('click', (event) => {
    const card = event.target.closest('.card');
    const button = event.target.closest('button');
    if (!card || !button) return;
    const clef = card.dataset.c;
    if (button.dataset.d) toggleNote(clef, +button.dataset.d, button);
    else if (button.dataset.p) applyPreset(clef, button.dataset.p);
  });

  cards.addEventListener('change', (event) => {
    const clef = event.target.dataset.on;
    if (!clef) return;
    settings.on[clef] = event.target.checked;
    renderCards();
    notesChanged();
  });

  const accidentals = document.getElementById('optAcc');
  accidentals.checked = settings.acc;
  accidentals.addEventListener('change', () => {
    settings.acc = accidentals.checked;
    save();
    onChange('acc');
  });

  const sound = document.getElementById('optSound');
  sound.checked = settings.sound;
  sound.addEventListener('change', () => {
    settings.sound = sound.checked;
    save();
    if (sound.checked) ensureAudio();
  });

  // Tempo voor "Op tempo": vaste keuzes, zodat records per tempo te vergelijken zijn.
  buttonGroup('optBpm', TEMPOS.map((bpm) => [bpm, bpm]), (bpm) => bpm === settings.bpm, (bpm) => {
    settings.bpm = bpm;
  });

  // Intervallen: welke groottes, en hoe ze op de balk staan.
  buttonGroup('optIv', INTERVALS.map((name, i) => [i + 1, name]), (size) => settings.iv.includes(size), (size) => {
    settings.iv = settings.iv.includes(size) ? settings.iv.filter((s) => s !== size) : [...settings.iv, size];
    renderWarning();
    onChange('intervals');
  });
  // Toonsoorten bij "Melodie lezen": minstens één blijft aan.
  const keyLabel = (name, count) => (count ? `${name} ${Math.abs(count)}${count > 0 ? '♯' : '♭'}` : name);
  buttonGroup('optKeys', KEYS.map(([name, count]) => [name, keyLabel(name, count)]), (key) => settings.keys.includes(key), (key) => {
    if (!settings.keys.includes(key)) settings.keys = [...settings.keys, key];
    else if (settings.keys.length > 1) settings.keys = settings.keys.filter((k) => k !== key);
    onChange('keys');
  });

  buttonGroup('optIvShow', [['melodic', 'Na elkaar'], ['harmonic', 'Samen'], ['both', 'Allebei']], (show) => show === settings.ivShow, (show) => {
    settings.ivShow = show;
    onChange('intervals');
  });

  const chordAcc = document.getElementById('optChordAcc');
  chordAcc.checked = settings.chordAcc;
  chordAcc.addEventListener('change', () => {
    settings.chordAcc = chordAcc.checked;
    save();
    onChange('chords');
  });

  const mic = document.getElementById('optMic');
  mic.checked = settings.mic;
  mic.addEventListener('change', () => setMic(mic.checked));
}

/**
 * Microfoon aan of uit; aan verbergt het klavier op het scherm.
 * Luisteren gebeurt alleen als het oefenscherm open is.
 */
export async function setMic(on) {
  settings.mic = on;
  save();
  document.body.classList.toggle('listening', on);
  buildKeyboard();
  // Geen luisteren buiten het oefenscherm, en niet bij Intervallen (daar is geen klavier).
  if (!on || document.getElementById('practice').hidden || document.body.classList.contains('answers')) {
    stopListening();
    return;
  }
  try {
    await startListening((m) => pressKey(m), (waiting) => {
      if (waiting) document.getElementById('hint').textContent = 'Tik ergens op het scherm om de microfoon te starten.';
      else buildKeyboard(); // zet de gewone hint terug
    });
  } catch (error) {
    console.error('Microfoon', error);
    document.getElementById('optMic').checked = false;
    await setMic(false);
    document.getElementById('hint').textContent = 'Geen toegang tot de microfoon. Geef de browser toestemming en zet de optie opnieuw aan.';
  }
}
