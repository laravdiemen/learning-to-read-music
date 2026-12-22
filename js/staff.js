/**
 * staff.js — Tekent de notenbalk met één noot erop (als SVG).
 *
 * Posities: "step" is hoeveel halve lijnafstanden de noot boven de onderste
 * lijn staat (0 = onderste lijn, 1 = eerste vak, ... 8 = bovenste lijn).
 */

import { CLEFS, noteName, scientificName } from './notes.js';
import { settings, pool } from './store.js';

const svg = document.getElementById('staff');

const GAP = 14;      // afstand tussen twee lijnen
const BOTTOM = 150;  // y van de onderste lijn
const NOTE_X = 215;  // x van de noot
const WIDTH = 360;

const yFor = (step) => BOTTOM - step * GAP / 2;

let view = [55, 190]; // zichtbaar stuk: [boven, onder]

/**
 * Past de hoogte van de tekening aan op de gekozen noten, zodat hulplijnen
 * en stokken altijd in beeld zijn, maar er geen onnodige lege ruimte is.
 */
export function fitView() {
  const accidentalRoom = settings.acc ? 6 : 0;
  let top = BOTTOM - 4 * GAP - 27;
  let bottom = BOTTOM + 25;

  for (const note of pool()) {
    const step = note.d - CLEFS[note.c].base;
    const y = yFor(step);
    const stemUp = step < 4;
    top = Math.min(top, y - (stemUp ? 52 : 9) - accidentalRoom);
    bottom = Math.max(bottom, y + (stemUp ? 9 : 52) + accidentalRoom);
  }

  view = [top - 6, bottom + 6];
  svg.setAttribute('viewBox', `0 ${view[0]} ${WIDTH} ${view[1] - view[0]}`);
}

const ledger = (y) => `<line class="st" x1="${NOTE_X - 17}" x2="${NOTE_X + 17}" y1="${y}" y2="${y}"/>`;

/**
 * Tekent de vraag. state: leeg tijdens het raden, 'ok' of 'bad' na het
 * antwoord (dan kleurt de noot en staat de naam erbij).
 */
export function drawStaff(question, state = '') {
  const clef = CLEFS[question.c];
  const step = question.d - clef.base;
  const y = yFor(step);

  let staff = '';
  for (let i = 0; i < 5; i++) {
    staff += `<line class="ln" x1="16" x2="344" y1="${BOTTOM - i * GAP}" y2="${BOTTOM - i * GAP}"/>`;
  }
  staff += `<text class="gl" x="22" y="${BOTTOM}" font-size="61">${clef.glyph}</text>`;

  let note = `<g class="nt ${state}">`;

  // Hulplijnen onder en boven de balk
  for (let k = -2; k >= step; k -= 2) note += ledger(yFor(k));
  for (let k = 10; k <= step; k += 2) note += ledger(yFor(k));

  // Stok: vanaf de middelste lijn omlaag, daaronder omhoog
  note += step >= 4
    ? `<line class="st" x1="${NOTE_X - 8}" x2="${NOTE_X - 8}" y1="${y + 2}" y2="${y + 49}"/>`
    : `<line class="st" x1="${NOTE_X + 8}" x2="${NOTE_X + 8}" y1="${y - 2}" y2="${y - 49}"/>`;

  // Nootkop
  note += `<ellipse class="hd" cx="${NOTE_X}" cy="${y}" rx="8.8" ry="6.2" transform="rotate(-22 ${NOTE_X} ${y})"/>`;

  // Kruis of mol
  if (question.a) {
    note += `<text class="gl gl2" x="${NOTE_X - 30}" y="${y + (question.a < 0 ? 4 : 0)}" font-size="${GAP * 3}" dominant-baseline="middle">${question.a > 0 ? '♯' : '♭'}</text>`;
  }

  // Naam na het antwoord, binnen beeld gehouden
  if (state) {
    const labelY = Math.min(view[1] - 6, Math.max(view[0] + 16, y + 5));
    note += `<text class="lbl" x="${NOTE_X + 30}" y="${labelY}">${noteName(question.d, question.a)} (${scientificName(question.d, question.a)})</text>`;
  }

  svg.innerHTML = staff + note + '</g>';
}

export function clearStaff() {
  svg.innerHTML = '';
}
