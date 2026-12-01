/**
 * Das „Wau wau“, wenn ein Hund richtig sitzt.
 *
 * Kein Audiodatei-Asset, sondern im Browser erzeugt: Ein Sägezahn, dessen
 * Tonhöhe kurz steigt und dann fällt, läuft durch einen Filter, der sich von
 * hell nach dunkel schließt – das klingt wie „wa-u“. Dazu ein Hauch Rauschen
 * für den Atem. Zwei solcher Beller, der zweite etwas tiefer.
 *
 * Der Klang folgt auf iPhones dem Lautlos-Schalter (`audioSession` als
 * „ambient“): Wer nebenbei spielt, soll nicht plötzlich bellen.
 */

let kontext: AudioContext | null = null;

function kontextHolen(): AudioContext | null {
  if (kontext) return kontext;
  const Klasse =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Klasse) return null;
  const sitzung = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (sitzung) sitzung.type = 'ambient';
  kontext = new Klasse();
  return kontext;
}

/** Ein kurzes Stück Rauschen, einmal erzeugt und für jeden Beller wiederverwendet. */
let rauschen: AudioBuffer | null = null;
function rauschenVon(ctx: AudioContext): AudioBuffer {
  if (rauschen && rauschen.sampleRate === ctx.sampleRate) return rauschen;
  const laenge = Math.floor(ctx.sampleRate * 0.25);
  rauschen = ctx.createBuffer(1, laenge, ctx.sampleRate);
  const daten = rauschen.getChannelData(0);
  for (let i = 0; i < laenge; i++) daten[i] = Math.random() * 2 - 1;
  return rauschen;
}

/** Ein einzelnes „Wau“, beginnend bei `start`, `hoehe` als Faktor auf die Grundtonhöhe. */
function beller(ctx: AudioContext, ziel: AudioNode, start: number, hoehe: number) {
  const dauer = 0.2;

  const ton = ctx.createOscillator();
  ton.type = 'sawtooth';
  ton.frequency.setValueAtTime(380 * hoehe, start);
  ton.frequency.linearRampToValueAtTime(520 * hoehe, start + 0.03);
  ton.frequency.exponentialRampToValueAtTime(230 * hoehe, start + dauer);

  // Der Filter macht aus dem Summen ein „wa-u“: erst offen, dann zu.
  const mund = ctx.createBiquadFilter();
  mund.type = 'lowpass';
  mund.Q.value = 6;
  mund.frequency.setValueAtTime(900, start);
  mund.frequency.linearRampToValueAtTime(2200, start + 0.04);
  mund.frequency.exponentialRampToValueAtTime(500, start + dauer);

  const lautstaerke = ctx.createGain();
  lautstaerke.gain.setValueAtTime(0.0001, start);
  lautstaerke.gain.exponentialRampToValueAtTime(0.5, start + 0.015);
  lautstaerke.gain.exponentialRampToValueAtTime(0.25, start + 0.09);
  lautstaerke.gain.exponentialRampToValueAtTime(0.0001, start + dauer);

  ton.connect(mund).connect(lautstaerke).connect(ziel);
  ton.start(start);
  ton.stop(start + dauer + 0.02);

  const atem = ctx.createBufferSource();
  atem.buffer = rauschenVon(ctx);
  const atemFilter = ctx.createBiquadFilter();
  atemFilter.type = 'bandpass';
  atemFilter.frequency.value = 1500;
  atemFilter.Q.value = 1.2;
  const atemLaut = ctx.createGain();
  atemLaut.gain.setValueAtTime(0.0001, start);
  atemLaut.gain.exponentialRampToValueAtTime(0.18, start + 0.01);
  atemLaut.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
  atem.connect(atemFilter).connect(atemLaut).connect(ziel);
  atem.start(start);
  atem.stop(start + 0.1);
}

/**
 * Spielt „wau wau“. Muss aus einem Tipp heraus aufgerufen werden – vorher
 * lassen Browser keinen Ton zu. Geht etwas schief, bleibt es eben still.
 */
export function wauWau() {
  try {
    const ctx = kontextHolen();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);

    const gesamt = ctx.createGain();
    gesamt.gain.value = 0.6;
    gesamt.connect(ctx.destination);

    const jetzt = ctx.currentTime + 0.02;
    beller(ctx, gesamt, jetzt, 1);
    beller(ctx, gesamt, jetzt + 0.26, 0.9);
  } catch {
    // Ton ist Beiwerk – ohne ihn geht das Spiel genauso.
  }
}
