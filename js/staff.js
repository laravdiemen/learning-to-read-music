/**
 * staff.js — Tekent de dubbele notenbalk (viool boven, bas onder) met één
 * noot erop, als SVG. Beide balken staan er altijd, ook als je maar één
 * sleutel oefent; de noot staat op de balk van zijn eigen sleutel.
 * Voor "Op tempo" en "Melodie lezen" kan de balk breder (fitView met
 * wideWidth) en tekenen stream.js en melody.js zelf noten op elke x met noteSvg.
 *
 * Posities: "step" is hoeveel halve lijnafstanden de noot boven de onderste
 * lijn staat (0 = onderste lijn, 1 = eerste vak, ... 8 = bovenste lijn).
 */

import { CLEFS, noteName, scientificName } from './notes.js';
import { settings, pool } from './store.js';

const svg = document.getElementById('staff');

const GAP = 14;      // afstand tussen twee lijnen
const NOTE_X = 215;  // x van de noot bij oefenen en de challenge
const NORMAL_WIDTH = 360;
const PX_PER_UNIT = 1.4; // schermpixels per eenheid bij een brede balk
const MAX_WIDTH = 1000;
let width = NORMAL_WIDTH;

/**
 * Breedte voor een brede balk: de noten ongeveer even groot als bij oefenen,
 * maar met meer ruimte ernaast. Body moet de klasse "wide" al hebben.
 */
export function wideWidth() {
  // ponytail: breedte vast bij de start; draai je het scherm, dan schaalt de balk mee
  const pixels = svg.getBoundingClientRect().width;
  return Math.round(Math.min(MAX_WIDTH, Math.max(NORMAL_WIDTH, pixels / PX_PER_UNIT)));
}
const STAFF_GAP = 6 * GAP; // ruimte tussen de twee balken, genoeg voor hulplijnen
const BOTTOM = {     // y van de onderste lijn per balk
  treble: 150,
  bass: 150 + 4 * GAP + STAFF_GAP,
};
const TOP = BOTTOM.treble - 4 * GAP; // bovenste lijn van de vioolbalk

const yFor = (clef, step) => BOTTOM[clef] - step * GAP / 2;

let view = [55, 190]; // zichtbaar stuk: [boven, onder]

/**
 * Past de hoogte van de tekening aan op de gekozen noten, zodat hulplijnen
 * en stokken altijd in beeld zijn, maar er geen onnodige lege ruimte is.
 */
export function fitView(newWidth = NORMAL_WIDTH) {
  width = newWidth;
  const accidentalRoom = settings.acc ? 6 : 0;
  let top = TOP - 27;
  let bottom = BOTTOM.bass + 25;

  for (const note of pool()) {
    const step = note.d - CLEFS[note.c].base;
    const y = yFor(note.c, step);
    const stemUp = step < 4;
    top = Math.min(top, y - (stemUp ? 52 : 9) - accidentalRoom);
    bottom = Math.max(bottom, y + (stemUp ? 9 : 52) + accidentalRoom);
  }

  view = [top - 6, bottom + 6];
  svg.setAttribute('viewBox', `0 ${view[0]} ${width} ${view[1] - view[0]}`);
}

/** De bovenkant en onderkant van de twee balken samen (voor de speellijn). */
export const STAFF_SPAN = [TOP, BOTTOM.bass];

/** De lege dubbele notenbalk met sleutels en accolade, over de huidige breedte. */
export function staffSvg() {
  let staff = '';
  for (const c of ['treble', 'bass']) {
    for (let i = 0; i < 5; i++) {
      staff += `<line class="ln" x1="16" x2="${width - 16}" y1="${BOTTOM[c] - i * GAP}" y2="${BOTTOM[c] - i * GAP}"/>`;
    }
    staff += `<text class="gl" x="22" y="${BOTTOM[c]}" font-size="61">${CLEFS[c].glyph}</text>`;
  }
  // Verticale lijn en accolade links, die de twee balken verbinden
  const mid = (TOP + BOTTOM.bass) / 2;
  const h = BOTTOM.bass - TOP;
  staff += `<line class="ln" x1="16" x2="16" y1="${TOP}" y2="${BOTTOM.bass}"/>`;
  staff += `<path class="br" d="M13 ${TOP} Q7 ${TOP} 7 ${TOP + h * 0.12} L7 ${mid - h * 0.08} Q7 ${mid} 3 ${mid} Q7 ${mid} 7 ${mid + h * 0.08} L7 ${BOTTOM.bass - h * 0.12} Q7 ${BOTTOM.bass} 13 ${BOTTOM.bass}"/>`;
  return staff;
}

/**
 * Eén noot (hulplijnen, stok, kop, voorteken) op x. Met label staat de naam
 * ernaast, binnen beeld gehouden.
 */
export function noteSvg(question, x, label = false) {
  const step = question.d - CLEFS[question.c].base;
  const y = yFor(question.c, step);
  const ledger = (ly) => `<line class="st" x1="${x - 17}" x2="${x + 17}" y1="${ly}" y2="${ly}"/>`;
  let note = '';

  // Hulplijnen onder en boven de balk
  for (let k = -2; k >= step; k -= 2) note += ledger(yFor(question.c, k));
  for (let k = 10; k <= step; k += 2) note += ledger(yFor(question.c, k));

  // Stok: vanaf de middelste lijn omlaag, daaronder omhoog
  note += step >= 4
    ? `<line class="st" x1="${x - 8}" x2="${x - 8}" y1="${y + 2}" y2="${y + 49}"/>`
    : `<line class="st" x1="${x + 8}" x2="${x + 8}" y1="${y - 2}" y2="${y - 49}"/>`;

  // Nootkop
  note += `<ellipse class="hd" cx="${x}" cy="${y}" rx="8.8" ry="6.2" transform="rotate(-22 ${x} ${y})"/>`;

  // Kruis of mol
  if (question.a) {
    note += `<text class="gl gl2" x="${x - 30}" y="${y + (question.a < 0 ? 4 : 0)}" font-size="${GAP * 3}" dominant-baseline="middle">${question.a > 0 ? '♯' : '♭'}</text>`;
  }

  if (label) {
    const labelY = Math.min(view[1] - 6, Math.max(view[0] + 16, y + 5));
    note += `<text class="lbl" x="${x + 30}" y="${labelY}">${noteName(question.d, question.a)} (${scientificName(question.d, question.a)})</text>`;
  }
  return note;
}

/**
 * Tekent de vraag. state: leeg tijdens het raden, 'ok' of 'bad' na het
 * antwoord (dan kleurt de noot en staat de naam erbij).
 */
export function drawStaff(question, state = '') {
  svg.innerHTML = `${staffSvg()}<g class="nt ${state}">${noteSvg(question, NOTE_X, !!state)}</g>`;
}

export function clearStaff() {
  svg.innerHTML = '';
}
