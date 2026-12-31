export type CategoryGroupId =
  | 'subjects'
  | 'school_life_group'
  | 'nature_daily'
  | 'society_world';

export type CategoryId =
  | 'all'
  // 教科
  | 'japanese_language'
  | 'math'
  | 'music'
  | 'arts_crafts'
  | 'home_ec'
  | 'pe_sports'
  | 'computer'
  // 学校生活
  | 'stationery'
  | 'classroom_life'
  | 'school_life'
  | 'school_lunch'
  | 'cleaning'
  | 'health_body'
  | 'school_events'
  | 'school_gyouji'
  // 自然・くらし
  | 'weather_season'
  | 'animals_nature'
  | 'play_treats'
  | 'feelings_stamps'
  | 'eto'
  | 'constellation'
  // 社会・世界
  | 'map_symbols'
  | 'social_geography'
  | 'japan_geography'
  | 'world_landmarks'
  | 'work_tools'
  | 'disaster_safety'
  | 'welfare_barrierfree'
  | 'japanese_events'
  | 'traditional_culture';
export type ItemCategoryId = Exclude<CategoryId, 'all'>;

export type GameMode = 'title' | 'memory' | 'bingo' | 'puzzle' | 'collection' | 'timetable';
export type ScreenState = 'title' | 'playing' | 'gameover';

export interface SchoolItem {
  id: string;
  name: string;
  kana: string;
  category: ItemCategoryId;
  image: string;
  trivia: string;
}

export interface CategoryGroupMeta {
  id: CategoryGroupId;
  label: string;
  shortLabel: string;
  icon: string;
  color: string;
  bgTint: string;
  borderColor: string;
  categories: ItemCategoryId[];
}

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  color: string;
  bgTint: string;
  borderColor: string;
  icon: string;
  group?: CategoryGroupId;
}

export interface SaveData {
  schemaVersion: number;
  unlocked: Record<string, number>; // itemId -> unlock/find count
  bestMemoryScore: number;
  bestBingoCount: number;
  bestPuzzleScore: number;
  bestPuzzleStreak: number;
  totalGamesPlayed: number;
  timetableCompletedDates?: Record<string, boolean>;
  timetableStampsTotal?: number;
}

export interface GameRuntimeState {
  screen: ScreenState;
  mode: GameMode;
  category: CategoryId;
  score: number;
  lives: number;
  timeLeft: number;
  streak: number;
  unlockedCount: number;
  totalItems: number;
  muted: boolean;
  player: { x: number; y: number };
}

export interface GameHandle {
  state: GameRuntimeState;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startMode(mode: GameMode): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
