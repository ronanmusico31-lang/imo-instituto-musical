// Web Audio API notification sound synthesizer for Bate-Papo IMO
// Works offline and inside PWAs without relying on external MP3 files.

let sharedAudioCtx: AudioContext | null = null;
let unlockListenersAttached = false;
let lastPlayedAt = 0;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function unlockAudioContext() {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {
      // Ignored until user interacts directly
    });
  }
}

export function initChatAudioUnlock() {
  if (typeof window === "undefined" || unlockListenersAttached) return;
  unlockListenersAttached = true;

  const handleFirstGesture = () => {
    unlockAudioContext();
  };

  window.addEventListener("pointerdown", handleFirstGesture, { passive: true });
  window.addEventListener("keydown", handleFirstGesture, { passive: true });
  window.addEventListener("touchstart", handleFirstGesture, { passive: true });
}

export function playChatNotificationSound() {
  const nowMs = Date.now();
  if (nowMs - lastPlayedAt < 600) return;
  lastPlayedAt = nowMs;

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const triggerChime = () => {
      const t = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.28, t);
      masterGain.connect(ctx.destination);

      const notes = [
        { freq: 1046.5, start: 0, duration: 0.16 }, // C6
        { freq: 1318.51, start: 0.1, duration: 0.28 }, // E6
      ];

      notes.forEach(({ freq, start, duration }) => {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const noteGain = ctx.createGain();
        const overtoneGain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t + start);

        overtone.type = "triangle";
        overtone.frequency.setValueAtTime(freq * 2, t + start);

        noteGain.gain.setValueAtTime(0.0001, t + start);
        noteGain.gain.linearRampToValueAtTime(0.9, t + start + 0.015);
        noteGain.gain.exponentialRampToValueAtTime(0.0008, t + start + duration);

        overtoneGain.gain.setValueAtTime(0.0001, t + start);
        overtoneGain.gain.linearRampToValueAtTime(0.2, t + start + 0.012);
        overtoneGain.gain.exponentialRampToValueAtTime(0.0005, t + start + duration * 0.7);

        osc.connect(noteGain);
        overtone.connect(overtoneGain);
        noteGain.connect(masterGain);
        overtoneGain.connect(masterGain);

        osc.start(t + start);
        osc.stop(t + start + duration + 0.02);

        overtone.start(t + start);
        overtone.stop(t + start + duration + 0.02);
      });
    };

    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(triggerChime)
        .catch(() => {
          // Audio blocked by browser policy before user gesture
        });
    } else {
      triggerChime();
    }
  } catch {
    // Fail silently if Web Audio is unavailable
  }
}
