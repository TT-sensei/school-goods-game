import { createAudio } from '../localAudio';

const TRACKS: Record<string, string> = {
  bgm: 'assets/audio/bgm_school.mp3',
  click: 'assets/audio/sfx_click.wav',
  flip: 'assets/audio/sfx_flip.wav',
  match: 'assets/audio/sfx_match.wav',
  combo: 'assets/audio/sfx_combo.wav',
  mismatch: 'assets/audio/sfx_mismatch.wav',
  stamp: 'assets/audio/sfx_stamp.wav',
  tick: 'assets/audio/sfx_tick.wav',
  snap: 'assets/audio/sfx_snap.wav',
  fanfare: 'assets/audio/sfx_fanfare.wav',
  unlock: 'assets/audio/sfx_unlock.wav',
  warn: 'assets/audio/sfx_warn.wav',
};

export type SfxName = Exclude<keyof typeof TRACKS, 'bgm'>;

class SoundController {
  private mgr = createAudio({
    bgmVolume: 0.34,
    sfxVolume: 0.72,
    muteStorageKey: 'school_goods_muted',
    defaultSfxMinGapMs: 35,
  });
  private loaded = false;
  private loadingPromise: Promise<void> | null = null;
  private bgmWanted = false;

  async initAndUnlock(): Promise<void> {
    this.mgr.unlock();
    if (!this.loaded && !this.loadingPromise) {
      this.loadingPromise = this.mgr
        .load(TRACKS)
        .then(() => {
          this.loaded = true;
          if (this.bgmWanted && !this.mgr.isMuted()) {
            this.mgr.playBgm('bgm', { loop: true, fadeMs: 350 });
          }
        })
        .catch(() => {
          // Graceful fallback if audio decode fails in headless browser
        });
    }
    this.bgmWanted = true;
    if (this.loaded && !this.mgr.isMuted()) {
      this.mgr.playBgm('bgm', { loop: true, fadeMs: 300 });
    }
  }

  play(sfx: SfxName, rate = 1.0): void {
    this.mgr.unlock();
    if (!this.loaded) {
      void this.initAndUnlock();
      return;
    }
    this.mgr.playSfx(sfx, { rate, jitter: 0.03 });
  }

  toggleMute(): boolean {
    this.mgr.unlock();
    const muted = this.mgr.toggleMute();
    if (!muted && this.loaded) {
      this.bgmWanted = true;
      this.mgr.playBgm('bgm', { loop: true, fadeMs: 250 });
    }
    return muted;
  }

  isMuted(): boolean {
    return this.mgr.isMuted();
  }
}

export const sound = new SoundController();
