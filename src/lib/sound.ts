// Beeps and spoken cues for timers. Beeps are drawn with Web Audio (no sound files); speech uses
// the phone's own voice where the web view offers one, and is skipped where it doesn't.

let ctx: AudioContext | null = null;

/** Call from a tap first: phones only allow sound that a tap started. */
export function unlockSound() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function beep(freq = 880, ms = 150, volume = 0.25) {
  if (!ctx) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    o.type = "sine";
    g.gain.setValueAtTime(volume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + ms / 1000 + 0.02);
  } catch {
    // No sound is fine.
  }
}

export function speak(text: string, lang?: string) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (lang) u.lang = lang;
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  } catch {
    // No voice is fine.
  }
}
