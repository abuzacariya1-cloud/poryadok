// Звуковой сигнал и вибрация для важных уведомлений (обед, банкет).
// Браузер разрешает звук только после первого касания экрана.

let ctx = null

export function unlockSound() {
  try {
    const A = window.AudioContext || window.webkitAudioContext
    if (!A) return
    ctx = ctx || new A()
    if (ctx.state === 'suspended') ctx.resume()
  } catch { /* звук недоступен */ }
}

export function chime(urgent = false) {
  try {
    // до первого касания браузер запрещает и звук, и вибрацию
    if (!ctx || !(navigator.userActivation?.hasBeenActive ?? true)) return
    if (navigator.vibrate) navigator.vibrate(urgent ? [220, 120, 220, 120, 220] : [160])
    const t = ctx.currentTime
    const notes = urgent ? [880, 660, 880, 660] : [660, 880]
    notes.forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = f
      const s = t + i * 0.22
      g.gain.setValueAtTime(0.0001, s)
      g.gain.exponentialRampToValueAtTime(0.25, s + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.2)
      o.connect(g).connect(ctx.destination)
      o.start(s)
      o.stop(s + 0.22)
    })
  } catch { /* звук недоступен */ }
}
