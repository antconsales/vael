/**
 * Log JSONL a rotazione: un file che non supera maxBytes, più `keep` file vecchi (.1 il più recente).
 * Le scritture sono in coda e serializzate; se il disco si blocca la coda ha un tetto e le righe in
 * eccesso vengono contate come perse invece di far crescere la memoria.
 */
import { appendFile, open, rename, rm, stat } from 'node:fs/promises'

export class RotatingLog {
  private queue: string[] = []
  private queuedBytes = 0
  private busy = false
  private size = -1
  dropped = 0
  written = 0

  constructor(
    readonly path: string,
    private maxBytes = 50 * 1024 * 1024,
    private keep = 5,
    private maxQueueBytes = 8 * 1024 * 1024,
    /** fsync dopo ogni scrittura: per i registri che non devono perdere righe (interventi del pubblico) */
    private durable = false,
  ) {}

  write(line: string): void {
    const l = line.endsWith('\n') ? line : line + '\n'
    if (this.queuedBytes + l.length > this.maxQueueBytes) {
      this.dropped++
      return
    }
    this.queue.push(l)
    this.queuedBytes += l.length
    if (!this.busy) void this.flush()
  }

  get pendingBytes(): number {
    return this.queuedBytes
  }

  /** Svuota la coda; risolve quando tutto ciò che era in coda è su disco (o perso per errore). */
  async flush(): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      while (this.queue.length) {
        const chunk = this.queue.join('')
        this.queue = []
        this.queuedBytes = 0
        if (this.size < 0) this.size = await stat(this.path).then((s) => s.size).catch(() => 0)
        if (this.size + chunk.length > this.maxBytes && this.size > 0) await this.rotate()
        try {
          if (this.durable) {
            const fh = await open(this.path, 'a')
            try {
              await fh.appendFile(chunk)
              await fh.sync()
            } finally {
              await fh.close()
            }
          } else await appendFile(this.path, chunk)
          this.size += Buffer.byteLength(chunk)
          this.written += chunk.length
        } catch {
          this.dropped++
        }
      }
    } finally {
      this.busy = false
    }
  }

  private async rotate(): Promise<void> {
    await rm(`${this.path}.${this.keep}`, { force: true }).catch(() => {})
    for (let i = this.keep - 1; i >= 1; i--) await rename(`${this.path}.${i}`, `${this.path}.${i + 1}`).catch(() => {})
    await rename(this.path, `${this.path}.1`).catch(() => {})
    this.size = 0
  }
}
