// Self-contained audio player using bundled files only. No external services.
export interface AudioManager {
  unlock(): void;
  load(tracks: Record<string, string>): Promise<void>;
  playBgm(name: string, opts?: { loop?: boolean; fadeMs?: number }): void;
  playSfx(name: string, opts?: { rate?: number; jitter?: number }): void;
  isMuted(): boolean;
  toggleMute(): boolean;
}
export function createAudio(opts: { bgmVolume?: number; sfxVolume?: number; muteStorageKey?: string; defaultSfxMinGapMs?: number } = {}): AudioManager {
  const tracks: Record<string, string> = {};
  let bgm: HTMLAudioElement | null = null;
  let muted = false;
  try { muted = opts.muteStorageKey ? localStorage.getItem(opts.muteStorageKey) === '1' : false; } catch { /* ignore */ }
  const lastPlay: Record<string, number> = {};
  return {
    unlock() { /* HTMLAudio needs no unlock beyond user gesture */ },
    async load(t) { Object.assign(tracks, t); },
    playBgm(name, o = {}) {
      if (muted || !tracks[name]) return;
      if (!bgm) { bgm = new Audio(); }
      if (!bgm.src.endsWith(tracks[name])) bgm.src = tracks[name];
      bgm.loop = o.loop !== false;
      bgm.volume = opts.bgmVolume ?? 0.3;
      void bgm.play().catch(() => { /* ignore */ });
    },
    playSfx(name, o = {}) {
      if (muted || !tracks[name]) return;
      const now = performance.now();
      if (now - (lastPlay[name] ?? 0) < (opts.defaultSfxMinGapMs ?? 0)) return;
      lastPlay[name] = now;
      const a = new Audio(tracks[name]);
      a.volume = opts.sfxVolume ?? 0.7;
      a.playbackRate = o.rate ?? 1;
      void a.play().catch(() => { /* ignore */ });
    },
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      try { if (opts.muteStorageKey) localStorage.setItem(opts.muteStorageKey, muted ? '1' : '0'); } catch { /* ignore */ }
      if (bgm) { if (muted) bgm.pause(); }
      return muted;
    },
  };
}
