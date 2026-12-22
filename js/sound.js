/**
 * sound.js — Een zelf opgebouwde pianotoon, helder genoeg voor kleine speakers.
 * Geen geluidsbestanden: de toon wordt uit boventonen samengesteld.
 */

import { settings } from './store.js';

let context = null;
let output = null;

/** Maakt de AudioContext aan (mag pas na een tik of klik van de gebruiker). */
export function ensureAudio() {
  if (!context && settings.sound) {
    try {
      context = new (window.AudioContext || window.webkitAudioContext)();
      output = context.createDynamicsCompressor();
      output.threshold.value = -14;
      output.ratio.value = 4;
      output.connect(context.destination);
    } catch {
      // Geen geluid mogelijk: dan maar stil.
    }
  }
  if (context?.state === 'suspended') context.resume().catch(() => {});
}

export function play(m) {
  if (settings.sound && context) voice(context, output, m, context.currentTime);
}

/**
 * Toon uit boventonen, met een vaste klankkleur in Hz (niet per noot):
 * energie vooral tussen 200 en 2500 Hz. Zo krijgen lage noten genoeg
 * boventonen om helder te klinken en worden hoge noten niet schel.
 */
function voice(ctx, destination, m, time) {
  const frequency = 440 * 2 ** ((m - 69) / 12);
  const length = Math.max(0.6, 1.5 - 0.8 * Math.log2(frequency / 65) / 4);

  const partials = [];
  for (let h = 1; h <= 24; h++) {
    const f = frequency * h * Math.sqrt(1 + 0.0003 * h * h); // pianosnaren zijn iets "uitgerekt"
    if (f > 7000) break;
    const highPass = (f / 260) ** 2 / (1 + (f / 260) ** 2);
    const lowPass = 1 / (1 + (f / 2200) ** 2);
    partials.push([f, h ** -0.6 * (0.35 + 0.65 * highPass) * lowPass]);
  }
  const volume = 0.3 / Math.sqrt(partials.reduce((sum, [, amp]) => sum + amp * amp, 0));

  const master = ctx.createGain();
  master.gain.setValueAtTime(0, time);
  master.gain.linearRampToValueAtTime(volume, time + 0.005);
  master.gain.setTargetAtTime(0, time + 0.7, 0.12);
  master.connect(destination);

  for (const [f, amp] of partials) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.value = f;
    gain.gain.setValueAtTime(amp, time);
    gain.gain.setTargetAtTime(0, time + 0.01, length / (1.2 + f / 900)); // hoge boventonen sterven sneller uit
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(time);
    oscillator.stop(time + 1.5);
  }

  // Zachte aanslag: een kort tikje ruis
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.025), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;

  const source = ctx.createBufferSource();
  const bandPass = ctx.createBiquadFilter();
  const noiseGain = ctx.createGain();
  source.buffer = noise;
  bandPass.type = 'bandpass';
  bandPass.frequency.value = 1200;
  bandPass.Q.value = 1;
  noiseGain.gain.value = 0.05;
  source.connect(bandPass);
  bandPass.connect(noiseGain);
  noiseGain.connect(destination);
  source.start(time);
}
