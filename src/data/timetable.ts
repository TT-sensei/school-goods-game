import { ItemCategoryId } from '../types';

export type PeriodMiniGame = 'memory' | 'puzzle' | 'bingo';

export interface TimetablePeriod {
  slotLabel: string;
  timeText: string;
  category: ItemCategoryId;
  gameType: PeriodMiniGame;
  missionText: string;
}

export interface DayTimetable {
  dayIndex: number; // 0 = Sun, 1 = Mon ... 6 = Sat
  dayName: string;
  dayShort: string;
  title: string;
  subtitle: string;
  isSpecial: boolean;
  periods: TimetablePeriod[];
}

export const MINI_GAME_META: Record<PeriodMiniGame, { icon: string; label: string; color: string }> = {
  memory: { icon: '🃏', label: 'ミニ神経衰弱', color: '#e85675' },
  puzzle: { icon: '🧩', label: '絵合わせパズル', color: '#ef8b1e' },
  bingo: { icon: '🎯', label: 'ミニビンゴ', color: '#2e90e8' },
};

export const WEEKLY_TIMETABLES: Record<number, DayTimetable> = {
  1: {
    dayIndex: 1,
    dayName: '月曜日',
    dayShort: '月',
    title: '月曜日の時間割',
    subtitle: '週のはじまり！国語・書写から元気に1時間目をスタートしよう！',
    isSpecial: false,
    periods: [
      {
        slotLabel: '1時間目',
        timeText: '8:45〜',
        category: 'japanese_language',
        gameType: 'memory',
        missionText: '国語・書写のどうぐペアを4組そろえよう！',
      },
      {
        slotLabel: '2時間目',
        timeText: '9:40〜',
        category: 'stationery',
        gameType: 'puzzle',
        missionText: '文房具・学用品のパズルを2問完成させよう！',
      },
      {
        slotLabel: 'きゅうしょく',
        timeText: '12:15〜',
        category: 'school_lunch',
        gameType: 'bingo',
        missionText: '給食メニューで1列ビンゴをそろえよう！',
      },
      {
        slotLabel: '3時間目',
        timeText: '13:45〜',
        category: 'pe_sports',
        gameType: 'memory',
        missionText: '体育のどうぐペアを4組そろえよう！',
      },
      {
        slotLabel: 'そうじ',
        timeText: '14:40〜',
        category: 'cleaning',
        gameType: 'puzzle',
        missionText: 'そうじのどうぐパズルを2問完成させよう！',
      },
    ],
  },
  2: {
    dayIndex: 2,
    dayName: '火曜日',
    dayShort: '火',
    title: '火曜日の時間割',
    subtitle: '地図記号や図工、ICTに天気の観察！いろんな発見があるよ！',
    isSpecial: false,
    periods: [
      {
        slotLabel: '1時間目',
        timeText: '8:45〜',
        category: 'map_symbols',
        gameType: 'memory',
        missionText: '地図記号のカードペアを4組そろえよう！',
      },
      {
        slotLabel: '2時間目',
        timeText: '9:40〜',
        category: 'arts_crafts',
        gameType: 'puzzle',
        missionText: '図工のどうぐパズルを2問完成させよう！',
      },
      {
        slotLabel: 'きゅうしょく',
        timeText: '12:15〜',
        category: 'school_lunch',
        gameType: 'memory',
        missionText: '今日の給食ペアを4組そろえよう！',
      },
      {
        slotLabel: '3時間目',
        timeText: '13:45〜',
        category: 'computer',
        gameType: 'bingo',
        missionText: 'ICT・新しい道具で1列ビンゴをそろえよう！',
      },
      {
        slotLabel: '4時間目',
        timeText: '14:40〜',
        category: 'weather_season',
        gameType: 'puzzle',
        missionText: '天気・きせつパズルを2問完成させよう！',
      },
    ],
  },
  3: {
    dayIndex: 3,
    dayName: '水曜日',
    dayShort: '水',
    title: '水曜日の時間割',
    subtitle: '算数や自然の観察、国語・書写、放課後のあそびまで盛りだくさん！',
    isSpecial: false,
    periods: [
      {
        slotLabel: '1時間目',
        timeText: '8:45〜',
        category: 'math',
        gameType: 'memory',
        missionText: '算数のどうぐペアを4組そろえよう！',
      },
      {
        slotLabel: '2時間目',
        timeText: '9:40〜',
        category: 'animals_nature',
        gameType: 'bingo',
        missionText: 'どうぶつ・しぜんで1列ビンゴをそろえよう！',
      },
      {
        slotLabel: 'きゅうしょく',
        timeText: '12:15〜',
        category: 'school_lunch',
        gameType: 'puzzle',
        missionText: '給食の絵合わせパズルを2問完成させよう！',
      },
      {
        slotLabel: '3時間目',
        timeText: '13:45〜',
        category: 'japanese_language',
        gameType: 'bingo',
        missionText: '国語・書写のどうぐで1列ビンゴをそろえよう！',
      },
      {
        slotLabel: '放課後',
        timeText: '14:40〜',
        category: 'play_treats',
        gameType: 'puzzle',
        missionText: 'あそび・おやつパズルを2問完成させよう！',
      },
    ],
  },
  4: {
    dayIndex: 4,
    dayName: '木曜日',
    dayShort: '木',
    title: '木曜日の時間割',
    subtitle: '日本の風景や福祉・バリアフリー、音楽、保健・からだを楽しく学ぼう！',
    isSpecial: false,
    periods: [
      {
        slotLabel: '1時間目',
        timeText: '8:45〜',
        category: 'japan_geography',
        gameType: 'bingo',
        missionText: '日本の風景で1列ビンゴをそろえよう！',
      },
      {
        slotLabel: '2時間目',
        timeText: '9:40〜',
        category: 'music',
        gameType: 'memory',
        missionText: '音楽の楽器ペアを4組そろえよう！',
      },
      {
        slotLabel: 'きゅうしょく',
        timeText: '12:15〜',
        category: 'school_lunch',
        gameType: 'puzzle',
        missionText: '給食の絵合わせパズルを2問完成させよう！',
      },
      {
        slotLabel: '3時間目',
        timeText: '13:45〜',
        category: 'welfare_barrierfree',
        gameType: 'memory',
        missionText: '福祉・バリアフリーのペアを4組そろえよう！',
      },
      {
        slotLabel: '4時間目',
        timeText: '14:40〜',
        category: 'health_body',
        gameType: 'puzzle',
        missionText: '保健・からだのパズルを2問完成させよう！',
      },
    ],
  },
  5: {
    dayIndex: 5,
    dayName: '金曜日',
    dayShort: '金',
    title: '金曜日の時間割',
    subtitle: '算数ビンゴに家庭科！日本の行事や帰りの会を楽しもう！',
    isSpecial: false,
    periods: [
      {
        slotLabel: '1時間目',
        timeText: '8:45〜',
        category: 'math',
        gameType: 'bingo',
        missionText: '算数のどうぐで1列ビンゴをそろえよう！',
      },
      {
        slotLabel: '2時間目',
        timeText: '9:40〜',
        category: 'home_ec',
        gameType: 'bingo',
        missionText: '家庭科のどうぐで1列ビンゴをそろえよう！',
      },
      {
        slotLabel: 'きゅうしょく',
        timeText: '12:15〜',
        category: 'school_lunch',
        gameType: 'memory',
        missionText: '金曜日の給食ペアを4組そろえよう！',
      },
      {
        slotLabel: '学校行事',
        timeText: '13:45〜',
        category: 'school_gyouji',
        gameType: 'memory',
        missionText: '学校行事のカードペアを4組そろえよう！',
      },
      {
        slotLabel: '帰りの会',
        timeText: '14:40〜',
        category: 'feelings_stamps',
        gameType: 'memory',
        missionText: 'きもち・スタンプペアを4組そろえよう！',
      },
    ],
  },
  6: {
    dayIndex: 6,
    dayName: '土曜日',
    dayShort: '土',
    title: '土曜わくわく特別時間割',
    subtitle: 'お休みスペシャル！日本の行事や学校行事、干支・星座がいっぱい！',
    isSpecial: true,
    periods: [
      {
        slotLabel: '1時間目',
        timeText: '9:00〜',
        category: 'eto',
        gameType: 'memory',
        missionText: '干支（えと）のどうぶつペアを4組そろえよう！',
      },
      {
        slotLabel: '2時間目',
        timeText: '10:00〜',
        category: 'japanese_events',
        gameType: 'bingo',
        missionText: '日本の行事で1列ビンゴをそろえよう！',
      },
      {
        slotLabel: 'おやつタイム',
        timeText: '12:00〜',
        category: 'play_treats',
        gameType: 'bingo',
        missionText: 'あそび・おやつで1列ビンゴをそろえよう！',
      },
      {
        slotLabel: '3時間目',
        timeText: '13:30〜',
        category: 'school_gyouji',
        gameType: 'puzzle',
        missionText: '学校行事のパズルを2問完成させよう！',
      },
      {
        slotLabel: 'お楽しみ会',
        timeText: '14:30〜',
        category: 'constellation',
        gameType: 'puzzle',
        missionText: '星座（せいざ）パズルを2問完成させよう！',
      },
    ],
  },
  0: {
    dayIndex: 0,
    dayName: '日曜日',
    dayShort: '日',
    title: '日曜おでかけ特別時間割',
    subtitle: 'お休みスペシャル！星座や地図記号、伝統文化と世界をめぐる時間割！',
    isSpecial: true,
    periods: [
      {
        slotLabel: '1時間目',
        timeText: '9:00〜',
        category: 'constellation',
        gameType: 'bingo',
        missionText: '星座（せいざ）で1列ビンゴをそろえよう！',
      },
      {
        slotLabel: '2時間目',
        timeText: '10:00〜',
        category: 'map_symbols',
        gameType: 'puzzle',
        missionText: '地図記号のパズルを2問完成させよう！',
      },
      {
        slotLabel: 'おやつタイム',
        timeText: '12:00〜',
        category: 'eto',
        gameType: 'puzzle',
        missionText: '干支（えと）パズルを2問完成させよう！',
      },
      {
        slotLabel: '3時間目',
        timeText: '13:30〜',
        category: 'world_landmarks',
        gameType: 'memory',
        missionText: '世界の名所ペアを4組そろえよう！',
      },
      {
        slotLabel: 'お楽しみ会',
        timeText: '14:30〜',
        category: 'traditional_culture',
        gameType: 'bingo',
        missionText: '伝統文化で1列ビンゴをそろえよう！',
      },
    ],
  },
};

export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function getTodayDayIndex(): number {
  return new Date().getDay();
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayTimetable(): DayTimetable {
  return WEEKLY_TIMETABLES[getTodayDayIndex()] ?? WEEKLY_TIMETABLES[1];
}
