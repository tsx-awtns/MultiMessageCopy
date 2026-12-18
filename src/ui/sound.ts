// Nexus Realm
// File: ui/sound.ts
// Purpose: Short interface tones from one shared audio context.

import settings from "../settings";

const TONES = { select: 820, deselect: 610, range: 980, copy: 1180, error: 280 };

let context: AudioContext | null = null;
let lastPlayed = 0;

export function playSound(tone: keyof typeof TONES) {
    const now = performance.now();
    if (!settings.store.enableSoundEffects || now - lastPlayed < 40) return;
    lastPlayed = now;
    try {
        context ??= new AudioContext();
        if (context.state === "suspended") void context.resume();
        const start = context.currentTime;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.setValueAtTime(TONES[tone], start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.06, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.12);
    } catch {
        context = null;
    }
}

export function closeSound() {
    void context?.close().catch(() => { });
    context = null;
}
