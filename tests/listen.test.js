import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIGHPASS_HZ, MIN_SILENCE, createTracker, detectPitch, frequencyToMidi, pitchCandidates } from '../js/listen.js';

const SAMPLE_RATE = 48000;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/**
 * Pianoachtige toon op tijd t (s). odd = sterkte van de oneven boventonen,
 * loud = lijst van boventonen die 6x zo sterk zijn.
 */
function piano(m, t, odd = 1, loud = []) {
  let x = 0;
  for (let h = 1; h <= 10; h++) {
    const strength = (h % 2 ? odd : 1) * (loud.includes(h) ? 6 : 1);
    x += strength / h * Math.sin(2 * Math.PI * hz(m) * h * Math.sqrt(1 + 0.0004 * h * h) * t + h);
  }
  return x * 0.1;
}

const tone = (m, length = 2048) => Float32Array.from({ length }, (_, i) => piano(m, i / SAMPLE_RATE));

/**
 * Speelt een stuk geluid af zoals de app het hoort (venster 2048, elke 800
 * samples een frame) en geeft de noten die meetellen.
 * hits: [starttijd, midi, sterkte, oneven boventonen, sterke boventonen], klinkt daarna uit.
 */
function listen(hits, seconds) {
  const signal = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
  for (const [start, m, volume, odd = 1, loud = []] of hits) {
    for (let i = Math.floor(start * SAMPLE_RATE); i < signal.length; i++) {
      const t = i / SAMPLE_RATE - start;
      signal[i] += volume * piano(m, t, odd, loud) * Math.exp(-t * 1.5) * Math.min(1, t / 0.005);
    }
  }
  const update = createTracker();
  const heard = [];
  for (let s = 0; s + 2048 <= signal.length; s += 800) {
    const window = signal.subarray(s, s + 2048);
    const rms = Math.sqrt(window.reduce((sum, x) => sum + x * x, 0) / window.length);
    const notes = rms < MIN_SILENCE ? [] : [...new Set(pitchCandidates(window, SAMPLE_RATE).map(frequencyToMidi))];
    const m = update(notes, rms);
    if (m !== null) heard.push(m);
  }
  return heard;
}

test('herkent noten van C2 tot Cis6', () => {
  for (const m of [36, 48, 57, 60, 69, 72, 84, 85]) {
    assert.equal(frequencyToMidi(detectPitch(tone(m), SAMPLE_RATE)), m, `MIDI ${m}`);
  }
});

test('ruis is geen toon', () => {
  const noise = Float32Array.from({ length: 2048 }, () => Math.random() - 0.5);
  assert.equal(detectPitch(noise, SAMPLE_RATE), null);
});

test('alleen een aanslag telt, één keer', () => {
  const update = createTracker();
  const heard = [];
  const feed = (m, rms, times) => {
    for (let i = 0; i < times; i++) {
      const r = update(m === null ? [] : [m], rms);
      if (r !== null) heard.push(r);
    }
  };
  feed(null, 0, 3);      // stilte
  feed(60, 0.2, 10);     // C4 aangeslagen en klinkt door: telt één keer
  feed(62, 0.15, 5);     // toonhoogte verandert zonder aanslag: telt niet
  feed(53, 0.1, 3);      // naklinkende noot twijfelt over het octaaf: telt niet
  feed(65, 0.1, 5);
  feed(62, 0.5, 5);      // D4 aangeslagen
  feed(62, 1, 1);        // aanslag van F4, maar het frame hoort nog D4
  feed(65, 1, 5);
  feed(null, 0.002, 130); // geruis, wordt de gemeten stilte
  feed(65, 0.005, 10);   // zacht spoor van een noot binnen het geruis: telt niet
  feed(null, 0.5, 1);    // tik zonder toon...
  feed(null, 0.4, 20);   // ...en daarna lang niets herkenbaars
  feed(67, 0.3, 5);      // later pas een toon, zonder nieuwe aanslag: telt niet
  assert.deepEqual(heard, [60, 62, 65]);
});

test('F4 terwijl F3 nog naklinkt is F4', () => {
  assert.deepEqual(listen([[0.05, 53, 3], [1, 65, 1.5]], 1.5), [53, 65]);
});

test('E4 met zwakke oneven boventonen is geen E5', () => {
  assert.deepEqual(listen([[0.05, 64, 1, 0.2]], 0.6), [64]);
  assert.deepEqual(listen([[0.05, 60, 1], [1, 64, 1.5, 0.2]], 1.5), [60, 64]); // ook na een andere noot
});

test('alleen octaven zijn kandidaat, geen boventonen zoals een kwint', () => {
  const f4 = Float32Array.from({ length: 2048 }, (_, i) => piano(65, i / SAMPLE_RATE, 1, [3, 6]));
  const notes = pitchCandidates(f4, SAMPLE_RATE).map(frequencyToMidi);
  assert.equal(notes[0], 65);
  for (const m of notes) assert.equal((m - 65) % 12, 0, `kandidaat ${m} is geen F`);
});

test('dezelfde toets opnieuw terwijl hij naklinkt blijft dezelfde noot', () => {
  assert.deepEqual(listen([[0.05, 65, 1, 0.2], [0.8, 65, 2, 0.2]], 1.3), [65, 65]);
});

/** Zelfde hoogdoorlaatfilter als BiquadFilterNode (RBJ, Q = 0,707), twee keer, zoals in de app. */
function highpass(x) {
  const w = 2 * Math.PI * HIGHPASS_HZ / SAMPLE_RATE, alpha = Math.sin(w) / (2 * Math.SQRT1_2), cos = Math.cos(w);
  const b0 = (1 + cos) / 2, b1 = -(1 + cos), a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
  for (let stage = 0; stage < 2; stage++) {
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      y[i] = (b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2) / a0;
      [x2, x1, y2, y1] = [x1, x[i], y1, y[i]];
    }
    x = y;
  }
  return x;
}

test('brom van het stopcontact maakt van F4 geen G1, en C2 blijft herkenbaar', () => {
  for (const m of [36, 60, 64, 65, 69]) {
    const signal = Float32Array.from({ length: SAMPLE_RATE / 2 }, (_, i) => {
      const t = i / SAMPLE_RATE;
      return piano(m, t) + 0.1 * Math.sin(2 * Math.PI * 50 * t) + 0.07 * Math.sin(2 * Math.PI * 100 * t);
    });
    const window = highpass(signal).subarray(12000, 12000 + 2048);
    assert.equal(frequencyToMidi(detectPitch(window, SAMPLE_RATE)), m, `MIDI ${m}`);
  }
});

test('ruis en nagalm maken van F4 geen F3 of Bes2', () => {
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const signal = new Float32Array(SAMPLE_RATE / 2);
  for (let i = 0; i < signal.length; i++) {
    const t = i / SAMPLE_RATE;
    let x = 0;
    for (let h = 1; h <= 12; h++) x += Math.exp(-t * h * 0.8) / h * Math.sin(2 * Math.PI * hz(65) * h * Math.sqrt(1 + 0.0004 * h * h) * t + h * 1.3);
    signal[i] = x + (random() - 0.5) * 0.5;
  }
  for (const [delay, gain] of [[331, 0.5], [797, 0.35], [1453, 0.25], [2111, 0.2]]) {
    for (let i = signal.length - 1; i >= delay; i--) signal[i] += gain * signal[i - delay];
  }
  const filtered = highpass(signal);
  for (let s = 4800; s + 2048 < filtered.length; s += 2400) {
    const f = detectPitch(filtered.subarray(s, s + 2048), SAMPLE_RATE);
    if (f) assert.equal(frequencyToMidi(f), 65, `op ${(s / SAMPLE_RATE).toFixed(2)} s`);
  }
});

test('stiltegrens past zich aan: zachte microfoon hoort zachte noot, lawaaiige kamer telt geruis niet', () => {
  const run = (frames) => {
    const update = createTracker();
    const heard = [];
    for (const [m, rms, times] of frames) {
      for (let i = 0; i < times; i++) {
        const r = update(m === null ? [] : [m], rms);
        if (r !== null) heard.push(r);
      }
    }
    return heard;
  };
  // Zachte microfoon: stilte 0,0001, een noot komt maar tot 0,0012
  assert.deepEqual(run([[null, 0.0001, 130], [65, 0.0012, 10]]), [65]);
  // Lawaaiige kamer: geruis rond 0,01, een sprongetje naar 0,02 met toevallig een toon telt niet
  assert.deepEqual(run([[null, 0.01, 130], [65, 0.02, 10]]), []);
  // ...maar een echte aanslag daarboven wel
  assert.deepEqual(run([[null, 0.01, 130], [65, 0.1, 10]]), [65]);
});
