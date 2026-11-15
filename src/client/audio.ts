/**
 * Audio armonico del mondo.
 * - Tutte le note stanno su una pentatonica di Re: niente può stonare.
 * - Di giorno il bordone è su Re (maggiore), di notte su Si (relativa minore):
 *   stesse note, colore più scuro.
 * - Le voci delle creature sono note morbide con attacco lento e coda lunga,
 *   limitate per non affollare il suono.
 */
const ROOT = 293.66 // Re4
// pentatonica di Re da La3 a Fa#5: registro centrale, niente note acute che pungono
const DEGREES = [-5, -3, 0, 2, 4, 7, 9, 12, 14, 16]
const MAX_NOTES_PER_SEC = 2.5

export class WorldAudio {
  private ctx: AudioContext
  private master: GainNode
  private wet: GainNode
  private dayDrone: GainNode
  private nightDrone: GainNode
  private recent: number[] = []
  /** F6: pioggia e vento del posto inquadrato (rumore filtrato che gira sempre, a volume zero quando non serve) */
  private rain: GainNode
  private wind: GainNode
  private noiseBuf: AudioBuffer
  /** registrazioni vere, se in `public/assets/sound/` ci sono i file (vedi docs/SUONO.md): prendono il posto del rumore generato */
  private thunders: AudioBuffer[] = []

  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'playback' })
    const comp = this.ctx.createDynamicsCompressor()
    comp.threshold.value = -20
    comp.ratio.value = 3
    this.master = this.ctx.createGain()
    this.master.gain.value = 0.55
    this.master.connect(comp).connect(this.ctx.destination)

    const reverb = this.ctx.createConvolver()
    reverb.buffer = this.impulse(5.5)
    this.wet = this.ctx.createGain()
    this.wet.gain.value = 0.7
    this.wet.connect(reverb).connect(this.master)

    // giorno: Re2, La2, Fa#3   notte: Si1, Fa#2, Re3 (relativa minore, stesse note)
    this.dayDrone = this.drone([73.42, 110.0, 185.0])
    this.nightDrone = this.drone([61.74, 92.5, 146.83])
    // F6: il clima ha una voce. Tutto generato qui: rumore bianco filtrato, nessun file audio.
    this.noiseBuf = this.noise(4)
    // pioggia: rumore chiaro e fitto; vento: rumore basso che respira
    this.rain = this.weather(5200, 'highpass', 0.7, 0)
    this.wind = this.weather(420, 'lowpass', 1.2, 0.11)
    void this.loadRecordings()
  }

  get running(): boolean {
    return this.ctx.state === 'running'
  }

  /** volume generale: 0..1 rispetto al normale, in `s` secondi (passaggio morbido di una ricarica) */
  fadeTo(level: number, s: number): void {
    const g = this.master.gain
    const t = this.ctx.currentTime
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(0.55 * level, t + Math.max(0.05, s))
  }

  resume(): Promise<void> {
    return this.ctx.resume()
  }

  /** dark: 0 giorno .. 1 notte */
  setDarkness(dark: number): void {
    const t = this.ctx.currentTime
    this.dayDrone.gain.setTargetAtTime(0.05 * (1 - dark), t, 2)
    this.nightDrone.gain.setTargetAtTime(0.05 * dark, t, 2)
  }

  /**
   * Se esistono, carica le registrazioni: `rain`, `wind` (anelli che girano sempre) e `thunder-1..4` (colpi singoli),
   * in .ogg o .mp3. Senza file resta il suono generato: il mondo non dipende da nessun file audio.
   */
  private async loadRecordings(): Promise<void> {
    const get = async (name: string): Promise<AudioBuffer | null> => {
      for (const ext of ['ogg', 'mp3']) {
        try {
          const r = await fetch(`/assets/sound/${name}.${ext}`)
          if (r.ok) return await this.ctx.decodeAudioData(await r.arrayBuffer())
        } catch {
          // file assente o non decodificabile: si resta sul suono generato
        }
      }
      return null
    }
    const loop = (buf: AudioBuffer, old: GainNode): GainNode => {
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.loop = true
      const g = this.ctx.createGain()
      g.gain.value = 0
      src.connect(g).connect(this.master)
      src.start()
      old.gain.value = 0
      old.disconnect()
      return g
    }
    const rain = await get('rain')
    if (rain) {
      this.rain = loop(rain, this.rain)
      this.rainPeak = 0.5
    }
    const wind = await get('wind')
    if (wind) {
      this.wind = loop(wind, this.wind)
      this.windPeak = 0.35
    }
    for (let i = 1; i <= 4; i++) {
      const t = await get(`thunder-${i}`)
      if (t) this.thunders.push(t)
    }
  }
  /** volume massimo di pioggia e vento: più alto per le registrazioni, che sono più morbide del rumore */
  private rainPeak = 0.16
  private windPeak = 0.1

  /** F6: quanto piove (0..1) e quanto tira il vento (0..1) nel posto inquadrato */
  setWeather(rain: number, wind: number): void {
    const t = this.ctx.currentTime
    this.rain.gain.setTargetAtTime(this.rainPeak * Math.min(1, Math.max(0, rain)), t, 0.8)
    this.wind.gain.setTargetAtTime(this.windPeak * Math.min(1, Math.max(0, wind)), t, 1.5)
  }

  /**
   * F6: tuono. `near` 0..1 quanto è vicino il fulmine, `pan` -1..1 da che parte; `delayS` il ritardo (il suono
   * arriva dopo il lampo, di più se è lontano).
   */
  thunder(near: number, pan: number, delayS: number): void {
    if (this.ctx.state !== 'running') return
    const t = this.ctx.currentTime + delayS
    if (this.thunders.length) {
      // un tuono registrato, scelto a turno; lontano è più piano e più scuro
      const rec = this.ctx.createBufferSource()
      rec.buffer = this.thunders[Math.floor(Math.random() * this.thunders.length)]
      const dark = this.ctx.createBiquadFilter()
      dark.type = 'lowpass'
      dark.frequency.value = 500 + 9000 * near
      const vol = this.ctx.createGain()
      vol.gain.value = 0.25 + 0.6 * near
      const side = this.ctx.createStereoPanner()
      side.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0
      rec.connect(dark).connect(vol).connect(side)
      side.connect(this.master)
      side.connect(this.wet)
      rec.start(t)
      return
    }
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.loop = true
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    // vicino: schiocco chiaro che poi rimbomba; lontano: solo il rimbombo
    lp.frequency.setValueAtTime(200 + 1400 * near, t)
    lp.frequency.exponentialRampToValueAtTime(70, t + 2.6)
    const g = this.ctx.createGain()
    const peak = 0.12 + 0.5 * near
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + 0.04)
    g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.5)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6)
    const p = this.ctx.createStereoPanner()
    p.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0
    src.connect(lp).connect(g).connect(p)
    p.connect(this.master)
    p.connect(this.wet)
    src.start(t)
    src.stop(t + 3.8)
  }

  /**
   * Nota di una creatura. pan in [-1,1], near in [0,1] (quanto è vicina alla camera).
   */
  note(degree: number, timbre: number, pan: number, near: number): void {
    const now = this.ctx.currentTime
    this.recent = this.recent.filter((t) => now - t < 1)
    if (this.recent.length >= MAX_NOTES_PER_SEC || near < 0.05) return
    this.recent.push(now)

    // voce morbida: sinusoide pura, attacco lento come un respiro, coda lunga nel riverbero
    const freq = ROOT * Math.pow(2, DEGREES[degree % DEGREES.length] / 12)
    const attack = 0.22 + (1 - timbre) * 0.25
    const release = 3.2 + timbre * 1.8
    const vol = 0.028 + 0.045 * near
    const out = this.ctx.createGain()
    out.gain.setValueAtTime(0, now)
    out.gain.linearRampToValueAtTime(vol, now + attack)
    out.gain.setTargetAtTime(0, now + attack, release / 4)

    const panner = this.ctx.createStereoPanner()
    // una vista larga zero (scheda nascosta) dà un valore non finito: al centro
    panner.pan.value = Number.isFinite(pan) ? Math.max(-0.8, Math.min(0.8, pan * 0.8)) : 0
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 650 + timbre * 650
    lp.Q.value = 0.3

    const o1 = this.ctx.createOscillator()
    o1.type = 'sine'
    o1.frequency.value = freq
    // vibrato lento e leggero: una voce, non un fischio
    const vib = this.ctx.createOscillator()
    vib.frequency.value = 4 + timbre * 1.5
    const vibDepth = this.ctx.createGain()
    vibDepth.gain.value = freq * 0.004
    vib.connect(vibDepth).connect(o1.frequency)
    // un filo di quinta sopra, appena accennata, per il colore del timbro
    const o2 = this.ctx.createOscillator()
    o2.type = 'sine'
    o2.frequency.value = freq * 1.5
    const g2 = this.ctx.createGain()
    g2.gain.value = 0.04 + timbre * 0.06

    o1.connect(lp)
    o2.connect(g2).connect(lp)
    lp.connect(out).connect(panner)
    const dry = this.ctx.createGain()
    dry.gain.value = 0.55
    panner.connect(dry).connect(this.master)
    panner.connect(this.wet)
    const end = now + attack + release + 0.5
    for (const o of [o1, o2, vib]) {
      o.start(now)
      o.stop(end)
    }
  }

  private drone(freqs: number[]): GainNode {
    const g = this.ctx.createGain()
    g.gain.value = 0
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 600
    g.connect(lp)
    lp.connect(this.master)
    lp.connect(this.wet)
    for (const f of freqs) {
      const o = this.ctx.createOscillator()
      o.type = 'triangle'
      o.frequency.value = f
      // respiro lento del volume
      const lfo = this.ctx.createOscillator()
      lfo.frequency.value = 0.05 + Math.random() * 0.05
      const depth = this.ctx.createGain()
      depth.gain.value = 0.35
      const vg = this.ctx.createGain()
      vg.gain.value = 0.65
      lfo.connect(depth).connect(vg.gain)
      o.connect(vg).connect(g)
      o.start()
      lfo.start()
    }
    return g
  }

  private noise(seconds: number): AudioBuffer {
    const len = Math.floor(this.ctx.sampleRate * seconds)
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    }
    return buf
  }

  /** un rumore filtrato che gira sempre; `breath` > 0 lo fa respirare piano (il vento va a folate) */
  private weather(freq: number, type: BiquadFilterType, q: number, breath: number): GainNode {
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.loop = true
    const f = this.ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    const g = this.ctx.createGain()
    g.gain.value = 0
    src.connect(f).connect(g).connect(this.master)
    if (breath > 0) {
      const lfo = this.ctx.createOscillator()
      lfo.frequency.value = breath
      const depth = this.ctx.createGain()
      depth.gain.value = freq * 0.45
      lfo.connect(depth).connect(f.frequency)
      lfo.start()
    }
    src.start()
    return g
  }

  private impulse(seconds: number): AudioBuffer {
    const rate = this.ctx.sampleRate
    const len = Math.floor(rate * seconds)
    const buf = this.ctx.createBuffer(2, len, rate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
    }
    return buf
  }
}
