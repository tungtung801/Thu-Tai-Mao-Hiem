/**
 * Tiny WebAudio sound kit — no external assets, works offline.
 * Sounds are subtle and can be muted from the header.
 */

let ctx: AudioContext | null = null
let muted = false

const getCtx = () => {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export const setMuted = (value: boolean) => {
  muted = value
}
export const isMuted = () => muted

type Tone = { freq: number; dur: number; type?: OscillatorType; delay?: number; gain?: number }

function play(tones: Tone[]) {
  if (muted) return
  const audio = getCtx()
  if (!audio) return
  const now = audio.currentTime
  tones.forEach(({ freq, dur, type = 'sine', delay = 0, gain = 0.12 }) => {
    const osc = audio.createOscillator()
    const env = audio.createGain()
    osc.type = type
    osc.frequency.value = freq
    env.gain.setValueAtTime(0.0001, now + delay)
    env.gain.exponentialRampToValueAtTime(gain, now + delay + 0.02)
    env.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur)
    osc.connect(env)
    env.connect(audio.destination)
    osc.start(now + delay)
    osc.stop(now + delay + dur + 0.02)
  })
}

export const sfx = {
  click: () => play([{ freq: 620, dur: 0.07, type: 'triangle', gain: 0.08 }]),
  correct: () =>
    play([
      { freq: 660, dur: 0.14, type: 'triangle' },
      { freq: 880, dur: 0.16, type: 'triangle', delay: 0.11 },
      { freq: 1180, dur: 0.2, type: 'triangle', delay: 0.23 },
    ]),
  wrong: () =>
    play([
      { freq: 300, dur: 0.18, type: 'sawtooth', gain: 0.07 },
      { freq: 190, dur: 0.26, type: 'sawtooth', delay: 0.14, gain: 0.07 },
    ]),
  draw: () => play([{ freq: 520, dur: 0.08, type: 'square', gain: 0.05 }]),
  card: () =>
    play([
      { freq: 740, dur: 0.1, type: 'triangle' },
      { freq: 980, dur: 0.12, type: 'triangle', delay: 0.08 },
    ]),
  boom: () =>
    play([
      { freq: 140, dur: 0.4, type: 'sawtooth', gain: 0.14 },
      { freq: 80, dur: 0.5, type: 'sine', delay: 0.05, gain: 0.16 },
    ]),
  shield: () =>
    play([
      { freq: 880, dur: 0.12, type: 'sine' },
      { freq: 1320, dur: 0.18, type: 'sine', delay: 0.1 },
    ]),
  win: () =>
    play([
      { freq: 784, dur: 0.16, type: 'triangle' },
      { freq: 988, dur: 0.16, type: 'triangle', delay: 0.14 },
      { freq: 1175, dur: 0.16, type: 'triangle', delay: 0.28 },
      { freq: 1568, dur: 0.3, type: 'triangle', delay: 0.42 },
    ]),
  turn: () => play([{ freq: 520, dur: 0.1, type: 'triangle', gain: 0.07 }, { freq: 700, dur: 0.14, type: 'triangle', delay: 0.1, gain: 0.07 }]),
}
