/**
 * store.js — De instellingen en de statistiek, bewaard in localStorage.
 *
 * settings: welke sleutels aan staan, welke noten gekozen zijn, en de opties.
 * stats:    per noot hoe vaak je hem goed en fout had, bijvoorbeeld
 *           { treble30: { ok: 4, bad: 1 } }. Wordt gebruikt om lastige
 *           noten vaker te vragen.
 */

import { CLEFS, range } from './notes.js';

const SETTINGS_KEY = 'nl-set';
const STATS_KEY = 'nl-stats';

const defaults = {
  on: { treble: true, bass: false },
  sel: { treble: range(28, 32), bass: range(24, 28) },
  acc: false,
  sound: true,
  mic: false,
};

export const settings = loadSettings();
export const stats = read(STATS_KEY) || {};

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

function loadSettings() {
  const saved = read(SETTINGS_KEY);
  if (!saved) return structuredClone(defaults);
  return {
    on: { ...defaults.on, ...saved.on },
    sel: { ...structuredClone(defaults.sel), ...saved.sel },
    acc: !!saved.acc,
    sound: saved.sound !== false,
    mic: !!saved.mic,
  };
}

export function save() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Opslaan lukt niet (privémodus of vol): de app werkt gewoon door.
  }
}

export function resetStats() {
  for (const key of Object.keys(stats)) delete stats[key];
  save();
}

/** Alle noten die nu meedoen, als lijst van { c: sleutel, d: stap }. */
export function pool() {
  const notes = [];
  for (const clef in CLEFS) {
    if (settings.on[clef]) for (const d of settings.sel[clef]) notes.push({ c: clef, d });
  }
  return notes;
}
