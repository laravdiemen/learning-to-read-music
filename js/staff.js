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
export function fitView(newWidth = NORMAL_WIDTH, reach = 0) {
  width = newWidth;
  const accidentalRoom = settings.acc ? 6 : 0;
  let top = TOP - 27;
  let bottom = BOTTOM.bass + 25;

  // reach: zoveel stappen boven elke gekozen noot kan er ook een noot komen (akkoorden).
  for (const note of pool()) {
    for (const extra of reach ? [0, reach] : [0]) {
      const step = note.d + extra - CLEFS[note.c].base;
      const y = yFor(note.c, step);
      const stemUp = step < 4;
      top = Math.min(top, y - (stemUp ? 52 : 9) - accidentalRoom);
      bottom = Math.max(bottom, y + (stemUp ? 9 : 52) + accidentalRoom);
    }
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
const stepOf = (note) => note.d - CLEFS[note.c].base;

/** Hulplijnen onder en boven de balk voor deze noot, van x1 tot x2. */
function ledgersSvg(note, x1, x2) {
  const step = stepOf(note);
  const ledger = (ly) => `<line class="st" x1="${x1}" x2="${x2}" y1="${ly}" y2="${ly}"/>`;
  let out = '';
  for (let k = -2; k >= step; k -= 2) out += ledger(yFor(note.c, k));
  for (let k = 10; k <= step; k += 2) out += ledger(yFor(note.c, k));
  return out;
}

const headSvg = (x, y) => `<ellipse class="hd" cx="${x}" cy="${y}" rx="8.8" ry="6.2" transform="rotate(-22 ${x} ${y})"/>`;

// Waar de grondlijn van het teken moet staan, gemeten aan de inkt van Noto Music
// op deze grootte: het midden van het kruis en het buikje van de mol op de lijn.
const SHARP_DROP = 5.5;
const FLAT_DROP = 3;

/** Kruis of mol op x, op de hoogte van de noot (leeg zonder voorteken). */
const accidentalSvg = (note, x, y) => (note.a
  ? `<text class="gl gl2" x="${x}" y="${y + (note.a > 0 ? SHARP_DROP : FLAT_DROP)}" font-size="${GAP * 3}">${note.a > 0 ? '♯' : '♭'}</text>`
  : '');

export function noteSvg(question, x, label = false) {
  const step = stepOf(question);
  const y = yFor(question.c, step);
  let note = ledgersSvg(question, x - 17, x + 17);

  // Stok: vanaf de middelste lijn omlaag, daaronder omhoog
  note += step >= 4
    ? `<line class="st" x1="${x - 8}" x2="${x - 8}" y1="${y + 2}" y2="${y + 49}"/>`
    : `<line class="st" x1="${x + 8}" x2="${x + 8}" y1="${y - 2}" y2="${y - 49}"/>`;

  note += headSvg(x, y) + accidentalSvg(question, x - 30, y);

  if (label) {
    const labelY = Math.min(view[1] - 6, Math.max(view[0] + 16, y + 5));
    note += `<text class="lbl" x="${x + 30}" y="${labelY}">${noteName(question.d, question.a)} (${scientificName(question.d, question.a)})</text>`;
  }
  return note;
}

// Plek van de kruizen en mollen in de voortekening, in stappen boven de onderste
// lijn van de vioolbalk (F5, C5, G5, ... en B4, E5, A4, ...). In de bas twee lager.
const SHARP_STEPS = [8, 5, 9, 6, 3, 7, 4];
const FLAT_STEPS = [4, 7, 3, 6, 2, 5, 1];
const SIGNATURE_X = 68;   // net rechts van de sleutels (en de puntjes van de bassleutel)
const SIGNATURE_GAP = 11; // tussen twee kruizen of mollen

/** Hoe ver de voortekening (aantal kruizen of mollen) naar rechts loopt. */
export const signatureEnd = (count) => SIGNATURE_X + Math.abs(count) * SIGNATURE_GAP;

/** De voortekening op beide balken: count > 0 kruizen, < 0 mollen. */
export function signatureSvg(count) {
  const steps = count > 0 ? SHARP_STEPS : FLAT_STEPS;
  let out = '';
  for (const clef of ['treble', 'bass']) {
    for (let i = 0; i < Math.abs(count); i++) {
      const step = steps[i] - (clef === 'bass' ? 2 : 0);
      const note = { c: clef, d: CLEFS[clef].base + step, a: Math.sign(count) };
      out += accidentalSvg(note, SIGNATURE_X + i * SIGNATURE_GAP, yFor(clef, step)).replace('gl gl2', 'gl');
    }
  }
  return out;
}

/**
 * Noten tegelijk (zelfde sleutel), met één stok. Bij een secunde staat de
 * hogere kop rechts ernaast, anders zouden ze over elkaar vallen.
 */
function chordSvg(notes, x) {
  const sorted = [...notes].sort((p, q) => p.d - q.d);
  const steps = sorted.map(stepOf);
  const ys = sorted.map((note, i) => yFor(note.c, steps[i]));
  const xs = sorted.map(() => x);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].d - sorted[i - 1].d === 1 && xs[i - 1] === x) xs[i] = x + 17;
  }
  const stemUp = xs.some((hx) => hx !== x) || (steps[0] + steps.at(-1)) / 2 < 4;

  let out = sorted.map((note, i) => ledgersSvg(note, x - 17, xs[i] + 17)).join('');
  out += stemUp
    ? `<line class="st" x1="${x + 8}" x2="${x + 8}" y1="${ys[0] - 2}" y2="${ys.at(-1) - 49}"/>`
    : `<line class="st" x1="${x - 8}" x2="${x - 8}" y1="${ys.at(-1) + 2}" y2="${ys[0] + 49}"/>`;
  out += sorted.map((note, i) => headSvg(xs[i], ys[i])).join('');
  // Voortekens van boven naar beneden steeds verder naar links, anders botsen ze.
  let accidentalX = x - 30;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (!sorted[i].a) continue;
    out += accidentalSvg(sorted[i], accidentalX, ys[i]);
    accidentalX -= 20;
  }
  return out;
}

/** Tekent een akkoord (noten tegelijk, zelfde sleutel). state: leeg, 'ok' of 'bad'. */
export function drawChord(notes, state = '') {
  svg.innerHTML = `${staffSvg()}<g class="nt ${state}">${chordSvg(notes, NOTE_X)}</g>`;
}

/**
 * Tekent een interval: { first, second, harmonic }. Na elkaar (melodisch)
 * of tegelijk boven elkaar (harmonisch). state: leeg, 'ok' of 'bad'.
 */
export function drawInterval({ first, second, harmonic }, state = '') {
  const body = harmonic ? chordSvg([first, second], NOTE_X) : noteSvg(first, NOTE_X - 45) + noteSvg(second, NOTE_X + 45);
  svg.innerHTML = `${staffSvg()}<g class="nt ${state}">${body}</g>`;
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
