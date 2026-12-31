import { loadState, registerAutoSave, saveState } from '../platform';
import { ITEM_MAP, SCHOOL_ITEMS } from '../data/items';
import { SaveData } from '../types';

const STORAGE_KEY = 'school_goods_collection_v1';

const DEFAULT_SAVE: SaveData = {
  schemaVersion: 1,
  unlocked: {},
  bestMemoryScore: 0,
  bestBingoCount: 0,
  bestPuzzleScore: 0,
  bestPuzzleStreak: 0,
  totalGamesPlayed: 0,
  timetableCompletedDates: {},
  timetableStampsTotal: 0,
};

function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SAVE, unlocked: {}, timetableCompletedDates: {} };
  }
  const obj = raw as Partial<SaveData>;
  const cleanUnlocked: Record<string, number> = {};
  if (obj.unlocked && typeof obj.unlocked === 'object') {
    for (const [k, v] of Object.entries(obj.unlocked)) {
      if (ITEM_MAP[k] && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        cleanUnlocked[k] = Math.floor(v);
      }
    }
  }
  const cleanDates: Record<string, boolean> = {};
  if (obj.timetableCompletedDates && typeof obj.timetableCompletedDates === 'object') {
    for (const [k, v] of Object.entries(obj.timetableCompletedDates)) {
      if (typeof k === 'string' && v === true) {
        cleanDates[k] = true;
      }
    }
  }
  return {
    schemaVersion: 1,
    unlocked: cleanUnlocked,
    bestMemoryScore: Number.isFinite(obj.bestMemoryScore) ? Math.max(0, Number(obj.bestMemoryScore)) : 0,
    bestBingoCount: Number.isFinite(obj.bestBingoCount) ? Math.max(0, Number(obj.bestBingoCount)) : 0,
    bestPuzzleScore: Number.isFinite(obj.bestPuzzleScore) ? Math.max(0, Number(obj.bestPuzzleScore)) : 0,
    bestPuzzleStreak: Number.isFinite(obj.bestPuzzleStreak) ? Math.max(0, Number(obj.bestPuzzleStreak)) : 0,
    totalGamesPlayed: Number.isFinite(obj.totalGamesPlayed) ? Math.max(0, Number(obj.totalGamesPlayed)) : 0,
    timetableCompletedDates: cleanDates,
    timetableStampsTotal: Number.isFinite(obj.timetableStampsTotal) ? Math.max(0, Number(obj.timetableStampsTotal)) : 0,
  };
}

class CollectionStore {
  private data: SaveData = { ...DEFAULT_SAVE, unlocked: {} };
  private unsubAutoSave: (() => void) | null = null;
  private onUnlockCb: ((itemId: string, isNew: boolean) => void) | null = null;
  private recentlyUnlocked = new Set<string>();
  // Collection starts locked; items unlock through play. The collection screen can toggle unlock-all for viewing.
  private unlockAll = false;

  async init(): Promise<void> {
    try {
      const loaded = await loadState<SaveData>(STORAGE_KEY, DEFAULT_SAVE);
      this.data = sanitizeSave(loaded);
    } catch {
      this.data = { ...DEFAULT_SAVE, unlocked: {} };
    }
    this.unsubAutoSave = registerAutoSave(() => ({ [STORAGE_KEY]: this.data }), {
      intervalMs: 12000,
    });
  }

  setOnUnlock(cb: (itemId: string, isNew: boolean) => void): void {
    this.onUnlockCb = cb;
  }

  getData(): SaveData {
    return this.data;
  }

  isUnlockAll(): boolean {
    return this.unlockAll;
  }

  setUnlockAll(enabled: boolean): void {
    this.unlockAll = enabled;
  }

  toggleUnlockAll(): boolean {
    this.unlockAll = !this.unlockAll;
    return this.unlockAll;
  }

  getUnlockedCount(): number {
    if (this.unlockAll) return SCHOOL_ITEMS.length;
    return Object.keys(this.data.unlocked).length;
  }

  getRecentlyUnlockedCount(): number {
    return this.recentlyUnlocked.size;
  }

  consumeRecentlyUnlocked(): string[] {
    const list = Array.from(this.recentlyUnlocked);
    this.recentlyUnlocked.clear();
    return list;
  }

  isUnlocked(itemId: string): boolean {
    if (this.unlockAll && Boolean(ITEM_MAP[itemId])) return true;
    return (this.data.unlocked[itemId] ?? 0) > 0;
  }

  getItemCount(itemId: string): number {
    return this.data.unlocked[itemId] ?? 0;
  }

  unlockItem(itemId: string): boolean {
    if (!ITEM_MAP[itemId]) return false;
    const isNew = !this.data.unlocked[itemId];
    this.data.unlocked[itemId] = (this.data.unlocked[itemId] ?? 0) + 1;
    if (isNew) {
      this.recentlyUnlocked.add(itemId);
    }
    void this.persist();
    this.onUnlockCb?.(itemId, isNew);
    return isNew;
  }

  recordMemoryScore(score: number): void {
    this.data.totalGamesPlayed += 1;
    if (score > this.data.bestMemoryScore) {
      this.data.bestMemoryScore = score;
    }
    void this.persist();
  }

  recordBingoWin(lines: number): void {
    this.data.totalGamesPlayed += 1;
    if (lines > this.data.bestBingoCount) {
      this.data.bestBingoCount = lines;
    }
    void this.persist();
  }

  recordPuzzleRun(score: number, streak: number): void {
    this.data.totalGamesPlayed += 1;
    if (score > this.data.bestPuzzleScore) {
      this.data.bestPuzzleScore = score;
    }
    if (streak > this.data.bestPuzzleStreak) {
      this.data.bestPuzzleStreak = streak;
    }
    void this.persist();
  }

  recordTimetablePeriodStamp(): void {
    this.data.timetableStampsTotal = (this.data.timetableStampsTotal ?? 0) + 1;
    void this.persist();
  }

  recordTimetableDayComplete(dateKey: string): void {
    this.data.totalGamesPlayed += 1;
    if (!this.data.timetableCompletedDates) {
      this.data.timetableCompletedDates = {};
    }
    this.data.timetableCompletedDates[dateKey] = true;
    void this.persist();
  }

  isTimetableCompletedToday(dateKey: string): boolean {
    return Boolean(this.data.timetableCompletedDates?.[dateKey]);
  }

  getTimetableStampsTotal(): number {
    return this.data.timetableStampsTotal ?? 0;
  }

  async persist(): Promise<void> {
    try {
      await saveState(STORAGE_KEY, this.data);
    } catch {
      // Ignore storage quota / sandbox errors gracefully
    }
  }

  dispose(): void {
    this.unsubAutoSave?.();
    this.unsubAutoSave = null;
  }
}

export const store = new CollectionStore();
