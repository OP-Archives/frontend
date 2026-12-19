/**
 * Decides when to save a resume position, the same way on web and native:
 * right away when playback starts, every `intervalMs` while playing, on pause,
 * and cleared when the last part ends.
 */
export class ResumeTracker {
  private lastSave: number | null = null;

  constructor(
    private readonly persist: { save: (seconds: number) => void; clear: () => void },
    private readonly intervalMs = 10_000
  ) {}

  /** Call often while playing (e.g. every second or on time updates). */
  playing(seconds: number, now = Date.now()) {
    if (seconds <= 0) return;
    if (this.lastSave === null || now - this.lastSave >= this.intervalMs) {
      this.persist.save(seconds);
      this.lastSave = now;
    }
  }

  /** Playback started or resumed: save immediately. */
  started(seconds: number, now = Date.now()) {
    this.lastSave = null;
    this.playing(seconds, now);
  }

  paused(seconds: number) {
    if (seconds > 0) this.persist.save(seconds);
    this.lastSave = Date.now();
  }

  /** `final`: the whole VOD finished (not just one part). */
  ended(final: boolean) {
    if (final) this.persist.clear();
  }
}
