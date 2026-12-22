/**
 * stream.js — "Op tempo": noten schuiven in een vast tempo van rechts naar
 * links over een brede notenbalk. Een noot is pas aan de beurt als de vorige
 * de rode speellijn voorbij is: dan staat hij binnen één tel van de lijn (het
 * gekleurde vak). Speel hem voordat hij de lijn passeert, anders is hij gemist.
 * Een verkeerde toets telt als fout. Toetsen daarbuiten klinken alleen.
 *
 * De noten staan op een lange "band" (een SVG-groep) die per frame naar links
 * schuift: noot i staat op x = eerste + i * SPACING, dus in het tempo komt er
 * elke tel één noot langs de lijn.
 */

import { midi, midiName, noteName } from './notes.js';
import { settings } from './store.js';
import { fitView, noteSvg, staffSvg, STAFF_SPAN } from './staff.js';
import { clearKeys, isCompact, showKey } from './keyboard.js';
import { isRight, pickNote, recordAnswer, setFeedback } from './quiz.js';
import { play } from './sound.js';
import { showResult } from './challenge.js';

const svg = document.getElementById('staff');

const SPACING = 80;            // afstand tussen twee noten: één tel
const LINE_X = 110;            // de speellijn, net rechts van de sleutels
const CLIP_X = 66;             // links hiervan verdwijnen de noten (daar staan de sleutels)
const LEAD_BEATS = 2;          // zoveel tellen tot de eerste noot bij de lijn is
const PX_PER_UNIT = 1.4;       // schermpixels per eenheid: bepaalt hoe breed de balk wordt
const MAX_WIDTH = 1000;
const KEY_FLASH_MS = 600;

let tape = null;    // de schuivende groep
let width = 0;
let speed = 0;      // eenheden per seconde
let startedAt = 0;
let offset = 0;     // hoe ver de band al naar links is geschoven
let frame = 0;
let flash = 0;
let running = false;
let notes = [];     // alle noten op de band, oudste eerst: { c, d, a, x, el }
let queue = [];     // de noten die nog gespeeld moeten worden, voorste eerst
let counts = { ok: 0, bad: 0, missed: 0 };

/** Zo breed dat de noten ongeveer even groot zijn als bij oefenen, maar je verder vooruit ziet. */
function streamWidth() {
  // ponytail: breedte vast bij de start; draai je het scherm tijdens een ronde, dan schaalt de balk mee
  const pixels = svg.getBoundingClientRect().width;
  return Math.round(Math.min(MAX_WIDTH, Math.max(360, pixels / PX_PER_UNIT)));
}

function addNote(x) {
  const note = pickNote(notes.at(-1));
  tape.insertAdjacentHTML('beforeend', `<g class="sn">${noteSvg(note, x)}</g>`);
  notes.push({ ...note, x, el: tape.lastElementChild });
  queue.push(notes.at(-1));
}

function mark(note, state) {
  note.el.setAttribute('class', `sn ${state}`);
}

function loop() {
  offset = (speed * (performance.now() - startedAt)) / 1000;
  tape.setAttribute('transform', `translate(${-offset} 0)`);

  // Nieuwe noten rechts aanvullen, oude links opruimen.
  while (notes.at(-1).x - offset < width + SPACING) addNote(notes.at(-1).x + SPACING);
  while (notes[0].x - offset < CLIP_X - SPACING) notes.shift().el.remove();

  // Voorbij de speellijn zonder antwoord: gemist.
  while (queue.length && queue[0].x - offset < LINE_X) {
    const note = queue.shift();
    counts.missed++;
    mark(note, 'bad');
    recordAnswer(note, false);
    setFeedback(`Gemist: dat was een ${noteName(note.d, note.a)}.`, 'bad');
  }
  frame = requestAnimationFrame(loop);
}

/** Start een ronde in het tempo uit de instellingen. Het oefenscherm moet al zichtbaar zijn. */
export function startStream() {
  stopStream();
  counts = { ok: 0, bad: 0, missed: 0 };
  setFeedback('');
  clearKeys();
  if (!pickNote(null)) {
    svg.innerHTML = '';
    setFeedback('Kies eerst een paar noten via Instellingen.');
    return false;
  }

  width = streamWidth();
  fitView(width);
  const [top, bottom] = STAFF_SPAN;
  svg.innerHTML = `${staffSvg()}
    <defs><clipPath id="tapeClip"><rect x="${CLIP_X}" y="-1000" width="${width - CLIP_X - 8}" height="3000"/></clipPath></defs>
    <rect class="zone" x="${LINE_X}" y="${top - 30}" width="${SPACING}" height="${bottom - top + 60}"/>
    <line class="pl" x1="${LINE_X}" x2="${LINE_X}" y1="${top - 30}" y2="${bottom + 30}"/>
    <g clip-path="url(#tapeClip)"><g id="tape"></g></g>`;
  tape = svg.querySelector('#tape');

  notes = [];
  queue = [];
  addNote(LINE_X + LEAD_BEATS * SPACING);
  speed = (SPACING * settings.bpm) / 60;
  startedAt = performance.now();
  offset = 0;
  running = true;
  frame = requestAnimationFrame(loop);
  return true;
}

export function stopStream() {
  running = false;
  cancelAnimationFrame(frame);
}

/** Een toets of een gehoorde noot tijdens "Op tempo". */
export function streamKey(m, button) {
  if (!settings.mic) play(m); // speel wat je aanraakt, net als een piano
  const note = queue[0];
  // Pas aan de beurt binnen één tel voor de lijn, dus als de vorige noot de lijn voorbij is.
  if (!running || !note || note.x - offset >= LINE_X + SPACING) return;

  queue.shift();
  const ok = isRight(m, note);
  clearKeys();
  clearTimeout(flash);
  if (ok) {
    counts.ok++;
    button?.classList.add('hit');
    setFeedback(`Goed: ${noteName(note.d, note.a)}.`, 'ok');
  } else {
    counts.bad++;
    button?.classList.add('miss'); // geen knop bij een noot via de microfoon
    showKey(midi(note.d, note.a));
    setFeedback(`Jij koos ${midiName(m, !isCompact())}. Dit was een ${noteName(note.d, note.a)}.`, 'bad');
  }
  flash = setTimeout(clearKeys, KEY_FLASH_MS);
  mark(note, ok ? 'ok' : 'bad');
  recordAnswer(note, ok);
}

/** Einde van de minuut: stoppen en het resultaat tonen. */
export function finishStream() {
  stopStream();
  const { ok, bad, missed } = counts;
  const total = ok + bad + missed;
  showResult({
    items: [
      [ok, 'goed'],
      [bad, 'fout'],
      [missed, 'gemist'],
      [total ? Math.round((ok / total) * 100) + '%' : '–', 'score'],
      [settings.bpm, 'noten per minuut'],
    ],
    run: { at: Date.now(), ok, bad, missed },
    extra: { mode: 'tempo', bpm: settings.bpm },
    lastColumn: ['Gemist', (r) => r.missed],
  });
}
