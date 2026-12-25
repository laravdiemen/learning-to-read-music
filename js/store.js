/**
 * store.js — De instellingen en de statistiek, bewaard in localStorage.
 *
 * settings: welke sleutels aan staan, welke noten gekozen zijn, en de opties.
 * stats:    per noot hoe vaak je hem goed en fout had, bijvoorbeeld
 *           { treble30: { ok: 4, bad: 1 } }. Wordt gebruikt om lastige
 *           noten vaker te vragen.
 * runs:     de gespeelde 1 minuut challenges, oudste eerst, elk met de
 *           sleutel van de instellingen waarmee ze gespeeld zijn.
 */

import { CLEFS, KEYS, range } from './notes.js';

const SETTINGS_KEY = 'nl-set';
const STATS_KEY = 'nl-stats';
const RUNS_KEY = 'nl-runs';
const MAX_RUNS = 500; // ponytail: oudste vallen weg; ruim genoeg voor een lijstje van de laatste vijf

/** De tempo's (noten per minuut) waaruit je kiest bij "Op tempo". */
export const TEMPOS = [20, 30, 40, 60, 80];

/** Hoe de twee noten van een interval staan: na elkaar, samen (boven elkaar) of allebei door elkaar. */
export const INTERVAL_SHOWS = ['melodic', 'harmonic', 'both'];

const defaults = {
  on: { treble: true, bass: false },
  sel: { treble: range(28, 32), bass: range(24, 28) },
  acc: false,
  sound: true,
  mic: false,
  bpm: 30,
  iv: [2, 3, 4, 5, 6, 7, 8], // intervalgroottes bij "Intervallen" (prime = 1)
  ivShow: 'both',
  keys: ['C'], // toonsoorten bij "Melodie lezen"; elk rijtje krijgt er willekeurig een
  chordAcc: false, // bij "Akkoorden": ook akkoorden met kruizen en mollen
};

export const settings = loadSettings();
export const stats = read(STATS_KEY) || {};
export const runs = read(RUNS_KEY) || [];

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
    bpm: TEMPOS.includes(saved.bpm) ? saved.bpm : defaults.bpm,
    iv: Array.isArray(saved.iv) ? saved.iv.filter((n) => Number.isInteger(n) && n >= 1 && n <= 8) : [...defaults.iv],
    ivShow: INTERVAL_SHOWS.includes(saved.ivShow) ? saved.ivShow : defaults.ivShow,
    keys: validKeys(saved.keys),
    chordAcc: !!saved.chordAcc,
  };
}

/** Alleen bekende toonsoorten, en altijd minstens één. */
function validKeys(keys) {
  const known = Array.isArray(keys) ? keys.filter((key) => KEYS.some(([name]) => name === key)) : [];
  return known.length ? known : [...defaults.keys];
}

export function save() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    localStorage.setItem(RUNS_KEY, JSON.stringify(runs));
  } catch {
    // Opslaan lukt niet (privémodus of vol): de app werkt gewoon door.
  }
}

export function resetStats() {
  for (const key of Object.keys(stats)) delete stats[key];
  runs.length = 0;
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

/**
 * Welke challenges je met elkaar kunt vergelijken: dezelfde noten, en wel
 * of geen kruizen en mollen (die horen bij de noten die je krijgt). Klavier
 * of microfoon maakt niet uit. extra scheidt de modi, bijvoorbeeld
 * { mode: 'tempo', bpm: 40 }; de challenge heeft geen extra.
 */
export function settingsKey(extra = {}) {
  const notes = pool().map((n) => n.c + n.d).sort();
  return JSON.stringify({ notes, acc: settings.acc, ...extra });
}

/**
 * Bewaar een gespeelde ronde ({ at, ok, bad, en avg of missed }). Geeft de
 * eerdere pogingen met dezelfde instellingen (en extra) terug, de nieuwste eerst.
 */
export function addRun(run, extra) {
  const key = settingsKey(extra);
  const earlier = runs.filter((r) => r.key === key).reverse();
  runs.push({ ...run, key });
  if (runs.length > MAX_RUNS) runs.splice(0, runs.length - MAX_RUNS);
  save();
  return earlier;
}

/** De beste poging: de meeste goed, bij gelijkspel de minste fout (gemist telt als fout). Null bij een lege lijst. */
const errors = (run) => run.bad + (run.missed ?? 0);
export const isBetter = (a, b) => a.ok > b.ok || (a.ok === b.ok && errors(a) < errors(b));
export const bestRun = (list) => list.reduce((best, r) => (!best || isBetter(r, best) ? r : best), null);
