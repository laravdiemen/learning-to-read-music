/**
 * listen.js — Luisteren naar een echte piano via de microfoon.
 *
 * De toonhoogte wordt bepaald met het YIN-algoritme (zoekt de periode van
 * het signaal). Een noot telt pas na een aanslag en als hij een paar frames
 * stabiel is. Geen DOM hier, zodat pitchCandidates en createTracker te testen zijn.
 *
 * Lastig is het octaaf. Klinkt er nog een lagere noot na (F3 onder een nieuwe
 * F4), dan lijkt het geheel op de lagere noot. Maar een noot met zwakke oneven
 * boventonen (E4) lijkt soms op het octaaf erboven. Eén geluidsfragment kan die
 * twee niet uit elkaar houden; wat er vóór de aanslag klonk wel. Daarom geeft
 * pitchCandidates de noot plus zijn hogere octaven als die ook kunnen, en kiest
 * de tracker de eerste die er voor de aanslag nog niet was.
 */

// De stiltegrens wordt gemeten: zoveel keer het zachtste achtergrondgeluid
// (frames zonder toon) van de laatste paar seconden. Zo werkt een zachte
// microfoon (iPad) net zo goed als een gevoelige, en telt geruis in een
// lawaaiige kamer niet mee. Naklinkende noten tellen niet als achtergrond.
export const MIN_SILENCE = 0.0003; // nooit gevoeliger dan dit
const NOISE_MARGIN = 3;
const NOISE_FRAMES = 120;  // ± 2 seconden aan frames zonder toon
const ATTACK = 1.8;        // RMS-sprong (factor) die als nieuwe aanslag telt
const ATTACK_FRAMES = 4;   // over zoveel frames mag die sprong verdeeld zijn
const ARMED_FRAMES = 15;   // na een aanslag zoveel frames (± 250 ms) om de noot te herkennen
const STABLE_FRAMES = 3;   // zoveel frames dezelfde noot voor hij telt
const RINGING_FRAMES = 10; // zoveel frames terug kijken wat er voor de aanslag klonk...
const RISING_FRAMES = 3;   // ...behalve de laatste, die bevatten al de nieuwe noot
const WARMUP_FRAMES = 30;  // eerste ± 0,5 s na het starten niets tellen: het opstarten zelf lijkt een aanslag
const STRICT = 0.15;       // diepe dip: zeker een periode (gewone YIN-drempel)
const LOOSE = 0.4;
const MARGIN = 0.1;        // zoveel ondieper dan de diepste dal mag de gekozen dal zijn         // ondiepe dip: kan de echte periode zijn als er iets naklinkt
const MIN_HZ = 60;         // laagste noot in de oefening is C2 (65 Hz)
// Brom van het stopcontact (50 Hz, 100 Hz) maakt een F4 (± 7 x 50 Hz) tot G1.
// Daarom eerst twee hoogdoorlaatfilters: ook lage noten blijven herkenbaar aan hun boventonen.
export const HIGHPASS_HZ = 200;
const MAX_HZ = 2000;

let context = null;
let stream = null;
let frame = 0;
let listeners = null; // AbortController van de tik-luisteraars
let session = 0; // telt elke start en stop, zodat een trage start geen tweede lus begint
let wakeLock = null; // houdt het scherm aan: tijdens het spelen raak je het niet aan

/**
 * Mogelijke grondfrequenties in Hz, de waarschijnlijkste eerst: de kortste
 * periode met een (bijna) diepste dip, daarna ondiepere dips op een of twee
 * octaven hoger. Andere dips (van boventonen, zoals een kwint) tellen niet.
 * Leeg als er geen duidelijke toon is.
 */
export function pitchCandidates(buffer, sampleRate) {
  const half = buffer.length >> 1;
  const minTau = Math.floor(sampleRate / MAX_HZ);
  const maxTau = Math.min(half - 1, Math.ceil(sampleRate / MIN_HZ));
  const d = new Float32Array(maxTau + 1);

  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const diff = buffer[i] - buffer[i + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }

  // Genormaliseerd met het lopend gemiddelde, zodat kleine tau niet wint.
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    running += d[tau];
    d[tau] = running ? (d[tau] * tau) / running : 1;
  }

  // Dalen onder LOOSE, van korte naar lange periode, tot de eerste diepe.
  const dips = [];
  for (let tau = Math.max(minTau, 2); tau < maxTau; tau++) {
    const b = d[tau];
    if (b >= LOOSE || b > d[tau - 1] || b > d[tau + 1]) continue;
    const a = d[tau - 1], c = d[tau + 1];
    const dip = [tau + ((a - c) / (2 * (a - 2 * b + c)) || 0), b];
    const previous = dips.at(-1);
    if (previous && tau < previous[0] * 1.1) {
      if (b < previous[1]) dips[dips.length - 1] = dip; // rimpel in dezelfde dal
    } else {
      dips.push(dip);
    }
    if (b < STRICT) break;
  }
  if (!dips.length) return [];

  // De kortste dal die bijna zo diep is als de diepste. Bij ruis of nagalm is
  // een veelvoud van de periode soms net iets dieper: dat is een te lage noot
  // (F4 werd zo F3 of Bes2, op 2x of 3x de periode).
  const deepest = Math.min(...dips.map(([, depth]) => depth));
  const best = dips.findIndex(([, depth]) => depth <= deepest + MARGIN);
  const base = dips[best][0];
  const octavesHigher = dips.slice(0, best).filter(([tau]) => {
    const octaves = Math.log2(base / tau);
    return Math.round(octaves) >= 1 && Math.abs(octaves - Math.round(octaves)) < 0.05;
  });
  return [base, ...octavesHigher.reverse().map(([tau]) => tau)].map((tau) => sampleRate / tau);
}

/** De gewone keuze: de waarschijnlijkste grondfrequentie, of null. */
export const detectPitch = (buffer, sampleRate) => pitchCandidates(buffer, sampleRate)[0] ?? null;

export const frequencyToMidi = (f) => Math.round(69 + 12 * Math.log2(f / 440));

/**
 * Houdt bij wanneer een gehoorde toon als nieuwe noot telt: alleen kort na een
 * aanslag (het geluid wordt duidelijk harder). Zo telt een naklinkende noot
 * nooit opnieuw, ook niet als de herkenning tussen octaven gaat twijfelen.
 * update(noten, rms): noten zijn de MIDI-kandidaten van pitchCandidates,
 * waarschijnlijkste eerst. Geeft de MIDI-noot terug op het moment dat hij telt, anders null.
 */
export function createTracker() {
  let candidate = null;
  let count = 0;
  let armed = 0; // frames dat we nog op een stabiele toon wachten na een aanslag
  let ringing = new Set(); // wat er klonk voor de laatste aanslag
  const recent = [];
  const heard = [];
  const noise = []; // RMS van de laatste frames zonder toon

  return function update(notes, rms) {
    // Vergelijk met het zachtste van de laatste frames: de vensters overlappen,
    // dus een aanslag wordt over een paar frames verdeeld harder.
    const silence = Math.max(MIN_SILENCE, NOISE_MARGIN * Math.min(...noise, Infinity));
    if (!notes.length) {
      noise.push(rms);
      if (noise.length > NOISE_FRAMES) noise.shift();
    }
    const before = Math.max(silence, ...recent);
    const quietest = Math.max(silence, recent.length ? Math.min(...recent) : 0);
    recent.push(rms);
    if (recent.length > ATTACK_FRAMES) recent.shift();
    heard.push(notes);
    if (heard.length > RINGING_FRAMES) heard.shift();

    if (rms > quietest * ATTACK && rms > before) {
      if (armed === 0) ringing = new Set(heard.slice(0, -RISING_FRAMES).flat());
      armed = ARMED_FRAMES;
      count = 0; // dit frame bevat nog de vorige toon
      candidate = null;
      return null;
    }
    if (armed === 0) return null;
    armed--;
    if (rms < silence || !notes.length) {
      count = 0;
      return null;
    }
    // Een hogere kandidaat wint alleen als hij nieuw is: F3 klonk na en nu is
    // er ook F4. Klonk alles al (dezelfde toets opnieuw), dan de gewone keuze.
    const m = notes.find((n) => !ringing.has(n)) ?? notes[0];
    count = m === candidate ? count + 1 : 1;
    candidate = m;
    if (count < STABLE_FRAMES) return null;
    armed = 0;
    return m;
  };
}

/**
 * Start de microfoon; onNote(m) bij elke herkende noot. Gooit een fout zonder toegang.
 * onWaiting(true) als de browser het geluid pauzeert tot een tik, onWaiting(false) zodra hij luistert.
 *
 * Roep dit aan direct in de afhandeling van een tik: Safari (iPhone, iPad)
 * laat geluidsverwerking alleen starten tijdens zo'n tik. Daarom wordt de
 * AudioContext gemaakt en gestart vóór het wachten op de microfoon.
 */
export async function startListening(onNote, onWaiting) {
  stopListening();
  const id = session;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume().catch(() => {});
  context = ctx;

  // Gepauzeerd (of op iOS "interrupted", bijvoorbeeld na een telefoontje):
  // opnieuw starten bij de volgende tik. Op iOS telt touchend/click, pointerdown niet.
  const events = new AbortController();
  listeners = events;
  const resume = () => {
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  for (const type of ['touchend', 'click', 'keydown']) document.addEventListener(type, resume, { signal: events.signal });
  document.addEventListener('visibilitychange', resume, { signal: events.signal });
  ctx.addEventListener('statechange', () => onWaiting?.(ctx.state !== 'running' && ctx.state !== 'closed'), { signal: events.signal });

  let newStream;
  try {
    newStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (error) {
    if (id === session) {
      stopListening();
      throw error;
    }
    return; // intussen al gestopt of opnieuw gestart
  }
  if (id !== session) {
    newStream.getTracks().forEach((track) => track.stop());
    return;
  }
  stream = newStream;

  // De browser laat het slot los als de pagina verborgen raakt; bij terugkomen opnieuw vragen.
  const keepAwake = () => {
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock?.request('screen').then((lock) => {
      if (id !== session) return lock.release();
      wakeLock?.release();
      wakeLock = lock;
    }).catch(() => {});
  };
  keepAwake();
  document.addEventListener('visibilitychange', keepAwake, { signal: events.signal });

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  let input = ctx.createMediaStreamSource(stream);
  for (let i = 0; i < 2; i++) {
    const filter = new BiquadFilterNode(ctx, { type: 'highpass', frequency: HIGHPASS_HZ });
    input.connect(filter);
    input = filter;
  }
  input.connect(analyser);

  const buffer = new Float32Array(analyser.fftSize);
  const update = createTracker();
  let warmup = WARMUP_FRAMES;
  const loop = () => {
    analyser.getFloatTimeDomainData(buffer);
    let sum = 0;
    for (const x of buffer) sum += x * x;
    const rms = Math.sqrt(sum / buffer.length);
    const notes = rms < MIN_SILENCE ? [] : [...new Set(pitchCandidates(buffer, ctx.sampleRate).map(frequencyToMidi))];
    let m = update(notes, rms);
    if (warmup > 0) {
      warmup--;
      m = null;
    }
    if (m !== null) onNote(m);
    frame = requestAnimationFrame(loop);
  };
  loop();
  onWaiting?.(ctx.state !== 'running');
}

export function stopListening() {
  session++;
  cancelAnimationFrame(frame);
  listeners?.abort();
  stream?.getTracks().forEach((track) => track.stop());
  context?.close().catch(() => {});
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  listeners = null;
  stream = null;
  context = null;
}
