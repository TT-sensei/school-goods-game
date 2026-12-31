import { CATEGORY_MAP, getItemsByCategory, shuffle } from '../data/items';
import {
  DAY_ORDER,
  DayTimetable,
  getTodayDateKey,
  getTodayDayIndex,
  MINI_GAME_META,
  TimetablePeriod,
  WEEKLY_TIMETABLES,
} from '../data/timetable';
import { sound } from '../systems/audio';
import { store } from '../systems/storage';
import { SchoolItem } from '../types';
import { ModeContext, ModeController } from './memory';

interface MiniRoundController {
  tick(dt: number): void;
  destroy(): void;
}

export function mountTimetableMode(ctx: ModeContext): ModeController {
  const todayDayIdx = getTodayDayIndex();
  const todayDateKey = getTodayDateKey();

  let selectedDayIdx = todayDayIdx;
  let timetable: DayTimetable = WEEKLY_TIMETABLES[selectedDayIdx] ?? WEEKLY_TIMETABLES[1];
  let phase: 'board' | 'playing' = 'board';
  let activePeriodIdx = 0;
  let clearedPeriods: boolean[] = timetable.periods.map(() => false);
  let totalScore = 0;

  let activeMini: MiniRoundController | null = null;
  let modalEl: HTMLElement | null = null;

  function getNextUnclearedIdx(): number {
    return clearedPeriods.findIndex((done) => !done);
  }

  function getClearedCount(): number {
    return clearedPeriods.filter(Boolean).length;
  }

  function cleanupMini(): void {
    activeMini?.destroy();
    activeMini = null;
  }

  function removeModal(): void {
    modalEl?.remove();
    modalEl = null;
  }

  function switchDay(dayIdx: number): void {
    cleanupMini();
    removeModal();
    selectedDayIdx = dayIdx;
    timetable = WEEKLY_TIMETABLES[selectedDayIdx] ?? WEEKLY_TIMETABLES[1];
    clearedPeriods = timetable.periods.map(() => false);
    activePeriodIdx = 0;
    phase = 'board';
    renderBoardView();
  }

  function resetCurrentDay(): void {
    cleanupMini();
    removeModal();
    clearedPeriods = timetable.periods.map(() => false);
    activePeriodIdx = 0;
    phase = 'board';
    renderBoardView();
  }

  function getPeriodPreviewImage(period: TimetablePeriod): string {
    const items = getItemsByCategory(period.category);
    return items[0]?.image ?? 'assets/sprites/hanamaru.webp';
  }

  function renderBoardView(): void {
    cleanupMini();
    removeModal();
    phase = 'board';

    const clearedCount = getClearedCount();
    const totalCount = timetable.periods.length;
    const nextIdx = getNextUnclearedIdx();
    const isToday = selectedDayIdx === todayDayIdx;
    const todayAlreadyCleared = store.isTimetableCompletedToday(todayDateKey);

    let primaryCtaLabel = '🔔 1時間目からスタート！';
    if (clearedCount >= totalCount) {
      primaryCtaLabel = '🔄 もういちど最初から挑戦！';
    } else if (clearedCount > 0 && nextIdx >= 0) {
      primaryCtaLabel = `🔔 ${timetable.periods[nextIdx].slotLabel}へすすむ！`;
    }

    ctx.root.innerHTML = `
      <header class="hud-bar">
        <div class="hud-group">
          <button class="btn btn-sm" id="tt-back">◀ もどる</button>
          <span class="mode-title-badge">📅 時間割モード</span>
          <span class="hud-pill" style="background:${timetable.isSpecial ? '#fff0f5' : '#e8f5e9'};border-color:${timetable.isSpecial ? '#d81b60' : '#2e7d32'};">
            ${timetable.isSpecial ? '🌟 特別時間割' : `🏫 ${timetable.dayName}`}
          </span>
        </div>
        <div class="hud-group">
          <span class="hud-pill">出席スタンプ <strong>${clearedCount} / ${totalCount}</strong></span>
          <span class="hud-pill">スコア <strong>${totalScore}</strong></span>
          <button class="btn btn-sm" id="tt-mute" aria-label="おと切り替え">${ctx.getMuteIcon()}</button>
        </div>
      </header>
      <div class="play-stage tt-stage">
        <section class="tt-board-card">
          <div class="tt-board-header">
            <div class="tt-board-title-group">
              <div class="tt-day-badge-row">
                <span class="tt-today-tag ${isToday ? 'is-today' : ''}">${isToday ? '📌 今日の時間割' : `📅 ${timetable.dayName}の時間割`}</span>
                ${isToday && todayAlreadyCleared ? '<span class="tt-cleared-today-tag">💮 今日コンプリート済！</span>' : ''}
              </div>
              <h2 class="tt-board-title">${timetable.title}</h2>
              <p class="tt-board-sub">${timetable.subtitle}</p>
            </div>
            <div class="tt-day-tabs" role="tablist" aria-label="曜日をえらぶ">
              ${DAY_ORDER.map((dIdx) => {
                const d = WEEKLY_TIMETABLES[dIdx];
                const active = dIdx === selectedDayIdx;
                const todayMark = dIdx === todayDayIdx;
                return `
                  <button type="button" class="tt-day-tab ${active ? 'active' : ''} ${d.isSpecial ? 'weekend' : ''}" data-day="${dIdx}" aria-selected="${active}">
                    ${d.dayShort}${todayMark ? '<span class="tt-dot" title="今日"></span>' : ''}
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="tt-periods-grid">
            ${timetable.periods
              .map((p, idx) => {
                const cat = CATEGORY_MAP[p.category] ?? CATEGORY_MAP.all;
                const gameMeta = MINI_GAME_META[p.gameType];
                const done = clearedPeriods[idx];
                const isNext = !done && idx === nextIdx;
                const previewImg = getPeriodPreviewImage(p);
                return `
                  <button
                    type="button"
                    class="tt-period-card ${done ? 'done' : ''} ${isNext ? 'is-next' : ''}"
                    data-period="${idx}"
                    style="--p-color:${cat.color};--p-tint:${cat.bgTint};--p-border:${cat.borderColor};"
                  >
                    <div class="tt-period-top">
                      <span class="tt-period-slot">${p.slotLabel}</span>
                      <span class="tt-period-time">${p.timeText}</span>
                    </div>
                    <div class="tt-period-art-wrap">
                      <img class="tt-period-art" src="${previewImg}" alt="${cat.label}" draggable="false" />
                      ${
                        done
                          ? `<div class="tt-period-stamp"><img src="assets/sprites/hanamaru.webp" alt="はなまる" draggable="false" /></div>`
                          : ''
                      }
                    </div>
                    <div class="tt-period-subject">${cat.icon} ${cat.shortLabel}</div>
                    <span class="tt-period-game-pill" style="background:${gameMeta.color};">${gameMeta.icon} ${gameMeta.label}</span>
                    ${
                      done
                        ? '<span class="tt-status-label done">💮 出席OK!</span>'
                        : isNext
                          ? '<span class="tt-status-label next">▶ つぎはコレ！</span>'
                          : '<span class="tt-status-label">タップで挑戦</span>'
                    }
                  </button>
                `;
              })
              .join('')}
          </div>

          <div class="tt-board-footer">
            <button type="button" class="btn btn-primary tt-start-cta" id="tt-start-btn">${primaryCtaLabel}</button>
          </div>
        </section>
      </div>
    `;

    ctx.root.querySelector('#tt-back')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });

    const muteBtn = ctx.root.querySelector<HTMLButtonElement>('#tt-mute');
    muteBtn?.addEventListener('click', () => {
      ctx.onToggleMute();
      muteBtn.textContent = ctx.getMuteIcon();
    });

    ctx.root.querySelectorAll<HTMLButtonElement>('.tt-day-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const dIdx = Number(tab.dataset.day);
        if (!Number.isInteger(dIdx) || dIdx === selectedDayIdx) return;
        sound.play('click');
        switchDay(dIdx);
      });
    });

    ctx.root.querySelectorAll<HTMLButtonElement>('.tt-period-card').forEach((card) => {
      card.addEventListener('click', () => {
        const pIdx = Number(card.dataset.period);
        if (!Number.isInteger(pIdx)) return;
        sound.play('click');
        startPeriod(pIdx);
      });
    });

    ctx.root.querySelector('#tt-start-btn')?.addEventListener('click', () => {
      sound.play('click');
      if (clearedCount >= totalCount) {
        resetCurrentDay();
        startPeriod(0);
      } else {
        startPeriod(nextIdx >= 0 ? nextIdx : 0);
      }
    });

    ctx.onStateUpdate({
      screen: 'playing',
      mode: 'timetable',
      category: timetable.periods[Math.max(0, nextIdx)]?.category ?? 'all',
      score: totalScore,
      streak: clearedCount,
      timeLeft: 0,
      unlockedCount: store.getUnlockedCount(),
    });
  }

  function startPeriod(periodIdx: number): void {
    cleanupMini();
    removeModal();
    activePeriodIdx = Math.max(0, Math.min(timetable.periods.length - 1, periodIdx));
    phase = 'playing';

    const period = timetable.periods[activePeriodIdx];
    const cat = CATEGORY_MAP[period.category] ?? CATEGORY_MAP.all;
    const gameMeta = MINI_GAME_META[period.gameType];

    ctx.root.innerHTML = `
      <header class="hud-bar">
        <div class="hud-group">
          <button class="btn btn-sm" id="tt-to-board">📅 時間割へ</button>
          <span class="mode-title-badge">${period.slotLabel}</span>
          <span class="hud-pill" style="background:${cat.bgTint};border-color:${cat.borderColor};">${cat.icon} ${cat.label}</span>
        </div>
        <div class="hud-group">
          <span class="hud-pill" style="background:${gameMeta.color};color:#fff;border-color:var(--ink);">${gameMeta.icon} ${gameMeta.label}</span>
          <span class="hud-pill">出席 <strong id="tt-hud-stamps">${getClearedCount()} / ${timetable.periods.length}</strong></span>
          <span class="hud-pill">スコア <strong id="tt-hud-score">${totalScore}</strong></span>
          <button class="btn btn-sm" id="tt-play-mute" aria-label="おと切り替え">${ctx.getMuteIcon()}</button>
        </div>
      </header>
      <div class="play-stage tt-play-stage">
        <div class="tt-mini-strip" aria-label="時間割の進みぐあい">
          ${timetable.periods
            .map((p, i) => {
              const c = CATEGORY_MAP[p.category] ?? CATEGORY_MAP.all;
              const done = clearedPeriods[i];
              const current = i === activePeriodIdx;
              return `
                <div class="tt-strip-chip ${done ? 'done' : ''} ${current ? 'current' : ''}">
                  <span>${p.slotLabel}</span>
                  <span>${c.icon}</span>
                  ${done ? '<span class="tt-strip-mark">💮</span>' : current ? '<span class="tt-strip-mark">▶</span>' : ''}
                </div>
              `;
            })
            .join('')}
        </div>
        <div class="tt-mission-banner">${period.missionText}</div>
        <div class="tt-game-host" id="tt-game-host"></div>
      </div>
    `;

    ctx.root.querySelector('#tt-to-board')?.addEventListener('click', () => {
      sound.play('click');
      renderBoardView();
    });

    const muteBtn = ctx.root.querySelector<HTMLButtonElement>('#tt-play-mute');
    muteBtn?.addEventListener('click', () => {
      ctx.onToggleMute();
      muteBtn.textContent = ctx.getMuteIcon();
    });

    const host = ctx.root.querySelector<HTMLElement>('#tt-game-host');
    if (!host) return;

    const onScoreDelta = (delta: number) => {
      totalScore += delta;
      const scoreEl = ctx.root.querySelector('#tt-hud-score');
      if (scoreEl) scoreEl.textContent = String(totalScore);
      ctx.onStateUpdate({ score: totalScore, unlockedCount: store.getUnlockedCount() });
    };

    const onPeriodClear = (roundBonus: number) => {
      handlePeriodCleared(activePeriodIdx, roundBonus);
    };

    ctx.onStateUpdate({
      screen: 'playing',
      mode: 'timetable',
      category: period.category,
      score: totalScore,
      streak: getClearedCount(),
      timeLeft: 0,
      unlockedCount: store.getUnlockedCount(),
    });

    if (period.gameType === 'memory') {
      activeMini = mountMiniMemory(host, period, ctx, onScoreDelta, onPeriodClear);
    } else if (period.gameType === 'puzzle') {
      activeMini = mountMiniPuzzle(host, period, ctx, onScoreDelta, onPeriodClear);
    } else {
      activeMini = mountMiniBingo(host, period, ctx, onScoreDelta, onPeriodClear);
    }
  }

  function handlePeriodCleared(periodIdx: number, roundBonus: number): void {
    const wasAlreadyCleared = clearedPeriods[periodIdx];
    clearedPeriods[periodIdx] = true;
    totalScore += 300 + roundBonus;
    if (!wasAlreadyCleared) {
      store.recordTimetablePeriodStamp();
    }

    const stampsEl = ctx.root.querySelector('#tt-hud-stamps');
    if (stampsEl) stampsEl.textContent = `${getClearedCount()} / ${timetable.periods.length}`;
    const scoreEl = ctx.root.querySelector('#tt-hud-score');
    if (scoreEl) scoreEl.textContent = String(totalScore);

    sound.play('stamp');
    sound.play('fanfare');

    const clearedCount = getClearedCount();
    const allCleared = clearedCount >= timetable.periods.length;
    ctx.fx.burstConfetti(allCleared ? 120 : 75);

    ctx.onStateUpdate({
      screen: allCleared ? 'gameover' : 'playing',
      mode: 'timetable',
      score: totalScore,
      streak: clearedCount,
      unlockedCount: store.getUnlockedCount(),
    });

    if (allCleared) {
      showDayCompleteModal();
    } else {
      showPeriodClearModal(periodIdx);
    }
  }

  function showPeriodClearModal(periodIdx: number): void {
    removeModal();
    const period = timetable.periods[periodIdx];
    const cat = CATEGORY_MAP[period.category] ?? CATEGORY_MAP.all;
    const nextIdx = getNextUnclearedIdx();
    const nextPeriod = nextIdx >= 0 ? timetable.periods[nextIdx] : null;
    const nextCat = nextPeriod ? CATEGORY_MAP[nextPeriod.category] ?? CATEGORY_MAP.all : null;
    const nextGame = nextPeriod ? MINI_GAME_META[nextPeriod.gameType] : null;

    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.innerHTML = `
      <div class="modal-card">
        <img class="modal-art col-modal-stamp-art" src="assets/sprites/hanamaru.webp" alt="はなまるスタンプ" />
        <h2>💮 ${period.slotLabel} クリア！</h2>
        <div style="font-size:15px;font-weight:900;color:${cat.borderColor};">
          ${cat.icon} ${cat.label} の出席スタンプをゲット！
        </div>
        <div class="modal-stats">
          <div class="modal-stat-box"><div class="k">出席スタンプ</div><div class="v">${getClearedCount()} / ${timetable.periods.length}</div></div>
          <div class="modal-stat-box"><div class="k">ごうけいスコア</div><div class="v">${totalScore}</div></div>
        </div>
        ${
          nextPeriod && nextCat && nextGame
            ? `<div class="tt-next-preview">
                つぎの時間：<strong>${nextPeriod.slotLabel} ${nextCat.icon} ${nextCat.label}</strong>（${nextGame.icon} ${nextGame.label}）
              </div>`
            : ''
        }
        <div class="modal-actions">
          ${
            nextIdx >= 0
              ? `<button class="btn btn-primary" id="tt-modal-next">🔔 つぎの時間へ！</button>`
              : ''
          }
          <button class="btn" id="tt-modal-board">📅 時間割を見る</button>
        </div>
      </div>
    `;

    modalEl.querySelector('#tt-modal-next')?.addEventListener('click', () => {
      sound.play('click');
      if (nextIdx >= 0) startPeriod(nextIdx);
    });
    modalEl.querySelector('#tt-modal-board')?.addEventListener('click', () => {
      sound.play('click');
      renderBoardView();
    });
    ctx.root.appendChild(modalEl);
  }

  function showDayCompleteModal(): void {
    removeModal();
    if (selectedDayIdx === todayDayIdx) {
      store.recordTimetableDayComplete(todayDateKey);
    }

    // Award 3 bonus collection stamps from today's subjects
    const dayItemPool = shuffle(
      timetable.periods.flatMap((p) => getItemsByCategory(p.category))
    );
    const seen = new Set<string>();
    const bonusItems: SchoolItem[] = [];
    for (const item of dayItemPool) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        bonusItems.push(item);
        store.unlockItem(item.id);
        if (bonusItems.length >= 3) break;
      }
    }

    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.innerHTML = `
      <div class="modal-card tt-complete-modal">
        <img class="modal-art col-modal-stamp-art" src="assets/sprites/hanamaru.webp" alt="コンプリート" />
        <h2>🎉 今日の時間割コンプリート！</h2>
        <div style="font-size:14px;font-weight:800;color:#5b3d28;">
          ${timetable.title} のぜんぶの授業に出席したよ！<br/>ボーナスコレクションスタンプを3個プレゼント！
        </div>
        <div class="tt-bonus-items">
          ${bonusItems
            .map(
              (item) => `
            <div class="tt-bonus-chip">
              <img src="${item.image}" alt="${item.name}" />
              <span>${item.name}</span>
            </div>`
            )
            .join('')}
        </div>
        <div class="modal-stats">
          <div class="modal-stat-box"><div class="k">出席スタンプ</div><div class="v">💮 ${timetable.periods.length} / ${timetable.periods.length}</div></div>
          <div class="modal-stat-box"><div class="k">ごうけいスコア</div><div class="v">${totalScore}</div></div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-leaf" id="tt-done-board">📅 時間割を見る</button>
          <button class="btn btn-primary" id="tt-done-again">🔄 もういちど</button>
          <button class="btn" id="tt-done-home">タイトルへ</button>
        </div>
      </div>
    `;

    modalEl.querySelector('#tt-done-board')?.addEventListener('click', () => {
      sound.play('click');
      renderBoardView();
    });
    modalEl.querySelector('#tt-done-again')?.addEventListener('click', () => {
      sound.play('click');
      resetCurrentDay();
      startPeriod(0);
    });
    modalEl.querySelector('#tt-done-home')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });
    ctx.root.appendChild(modalEl);
  }

  renderBoardView();

  return {
    tick(dt: number) {
      if (phase === 'playing') {
        activeMini?.tick(dt);
      }
    },
    destroy() {
      cleanupMini();
      removeModal();
    },
  };
}

/* =========================================================
 * Mini-Game 1: Mini Memory Match (4 pairs = 8 cards)
 * ========================================================= */
function mountMiniMemory(
  host: HTMLElement,
  period: TimetablePeriod,
  ctx: ModeContext,
  onScoreDelta: (delta: number) => void,
  onClear: (bonus: number) => void
): MiniRoundController {
  const PAIRS = 4;
  const catItems = shuffle(getItemsByCategory(period.category)).slice(0, PAIRS);
  const deck = shuffle([...catItems, ...catItems]);

  interface CardState {
    item: SchoolItem;
    flipped: boolean;
    matched: boolean;
    el: HTMLButtonElement | null;
  }

  const cards: CardState[] = deck.map((item) => ({
    item,
    flipped: false,
    matched: false,
    el: null,
  }));

  let flipped: number[] = [];
  let pendingMismatch: [number, number] | null = null;
  let lockTimer = 0;
  let matches = 0;
  let combo = 0;
  let cleared = false;

  host.innerHTML = `<div class="memory-board tt-mini-memory" id="tt-mem-board"></div>`;
  const boardEl = host.querySelector<HTMLElement>('#tt-mem-board')!;

  function updateGridCols(): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    const cols = isPortrait ? 2 : 4;
    const rows = isPortrait ? 4 : 2;
    boardEl.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    boardEl.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
  }

  updateGridCols();
  const cat = CATEGORY_MAP[period.category] ?? CATEGORY_MAP.all;

  cards.forEach((card, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mem-card';
    btn.setAttribute('aria-label', 'カードをめくる');
    btn.innerHTML = `
      <div class="mem-card-inner">
        <div class="mem-face mem-back">
          <img src="assets/sprites/hanamaru.webp" alt="" draggable="false" />
        </div>
        <div class="mem-face mem-front">
          <div class="mem-cat-bar" style="background:${cat.color};"></div>
          <img src="${card.item.image}" alt="${card.item.name}" draggable="false" />
          <div class="mem-label">${card.item.name}</div>
        </div>
      </div>
    `;
    btn.addEventListener('click', () => {
      if (cleared || lockTimer > 0) return;
      if (card.flipped || card.matched) return;
      sound.play('flip');
      card.flipped = true;
      btn.classList.add('flipped');
      flipped.push(idx);

      if (flipped.length === 2) {
        const [i1, i2] = flipped;
        const c1 = cards[i1];
        const c2 = cards[i2];
        if (c1.item.id === c2.item.id) {
          c1.matched = true;
          c2.matched = true;
          c1.el?.classList.add('matched');
          c2.el?.classList.add('matched');
          flipped = [];
          matches += 1;
          combo += 1;
          onScoreDelta(100 + (combo - 1) * 40);
          sound.play(combo >= 2 ? 'combo' : 'match', Math.min(1.25, 1 + (combo - 1) * 0.05));

          const r1 = c1.el?.getBoundingClientRect();
          const r2 = c2.el?.getBoundingClientRect();
          if (r1) ctx.fx.burstSparkles(r1.left + r1.width / 2, r1.top + r1.height / 2, 14);
          if (r2) ctx.fx.burstSparkles(r2.left + r2.width / 2, r2.top + r2.height / 2, 14);
          store.unlockItem(c1.item.id);

          if (matches >= PAIRS) {
            cleared = true;
            onClear(100);
          }
        } else {
          combo = 0;
          pendingMismatch = [i1, i2];
          lockTimer = 0.65;
          sound.play('mismatch');
          c1.el?.classList.add('shake');
          c2.el?.classList.add('shake');
        }
      }
    });
    card.el = btn;
    boardEl.appendChild(btn);
  });

  window.addEventListener('resize', updateGridCols);

  return {
    tick(dt: number) {
      if (lockTimer > 0) {
        lockTimer -= dt;
        if (lockTimer <= 0 && pendingMismatch) {
          const [i1, i2] = pendingMismatch;
          for (const i of [i1, i2]) {
            cards[i].flipped = false;
            cards[i].el?.classList.remove('flipped', 'shake');
          }
          flipped = [];
          pendingMismatch = null;
        }
      }
    },
    destroy() {
      window.removeEventListener('resize', updateGridCols);
    },
  };
}

/* =========================================================
 * Mini-Game 2: Mini Picture Puzzle (2 quick 2x2 puzzles)
 * ========================================================= */
function mountMiniPuzzle(
  host: HTMLElement,
  period: TimetablePeriod,
  ctx: ModeContext,
  onScoreDelta: (delta: number) => void,
  onClear: (bonus: number) => void
): MiniRoundController {
  const TARGET_PUZZLES = 2;
  const items = shuffle(getItemsByCategory(period.category)).slice(0, TARGET_PUZZLES);
  let puzzleIdx = 0;
  let order: number[] = [];
  let selectedSlot: number | null = null;
  let showHint = false;
  let transitionTimer = 0;
  let cleared = false;

  host.innerHTML = `
    <div class="puzzle-layout">
      <div class="puzzle-board-panel">
        <div class="puzzle-grid" id="tt-puz-grid"></div>
      </div>
      <aside class="puzzle-side-panel">
        <div style="display:flex;flex-direction:column;gap:6px;flex:1;">
          <div style="font-size:12px;font-weight:900;color:#8a5a2b;" id="tt-puz-step">だい 1 / ${TARGET_PUZZLES} もん</div>
          <h3 class="puzzle-target-name" id="tt-puz-name">---</h3>
          <div class="puzzle-instruction">2つのピースをタップ（またはドラッグ）して入れかえよう！</div>
          <button class="btn btn-sm btn-sky" id="tt-puz-hint" style="margin-top:4px;">👀 お手本を見る</button>
        </div>
        <div class="puzzle-hint-box">
          <img id="tt-puz-hint-img" class="silhouette" src="assets/sprites/hanamaru.webp" alt="シルエット" />
        </div>
      </aside>
    </div>
  `;

  const gridEl = host.querySelector<HTMLElement>('#tt-puz-grid')!;
  const stepEl = host.querySelector<HTMLElement>('#tt-puz-step')!;
  const nameEl = host.querySelector<HTMLElement>('#tt-puz-name')!;
  const hintImgEl = host.querySelector<HTMLImageElement>('#tt-puz-hint-img')!;
  const hintBtn = host.querySelector<HTMLButtonElement>('#tt-puz-hint')!;

  hintBtn.addEventListener('click', () => {
    sound.play('click');
    showHint = !showHint;
    hintImgEl.classList.toggle('silhouette', !showHint);
    hintBtn.textContent = showHint ? '🙈 シルエットに戻す' : '👀 お手本を見る';
  });

  function dealPuzzle(): void {
    const item = items[puzzleIdx];
    if (!item) return;
    selectedSlot = null;
    showHint = false;
    hintImgEl.classList.add('silhouette');
    hintBtn.textContent = '👀 お手本を見る';

    let shuffled = shuffle([0, 1, 2, 3]);
    if (shuffled.every((v, i) => v === i)) {
      [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    }
    order = shuffled;

    stepEl.textContent = `だい ${puzzleIdx + 1} / ${TARGET_PUZZLES} もん`;
    nameEl.textContent = item.name;
    hintImgEl.src = item.image;
    renderPieces(false);
  }

  function renderPieces(solved: boolean): void {
    const item = items[puzzleIdx];
    if (!item) return;
    gridEl.classList.toggle('solved', solved);
    gridEl.style.gridTemplateColumns = 'repeat(2, 1fr)';
    gridEl.style.gridTemplateRows = 'repeat(2, 1fr)';
    gridEl.innerHTML = '';

    order.forEach((pieceIdx, slotIdx) => {
      const pr = Math.floor(pieceIdx / 2);
      const pc = pieceIdx % 2;
      const pieceEl = document.createElement('div');
      pieceEl.className = 'puzzle-piece';
      if (!solved && slotIdx === selectedSlot) pieceEl.classList.add('selected');
      if (!solved && pieceIdx === slotIdx) pieceEl.classList.add('correct-hint');

      pieceEl.style.backgroundImage = `url('${item.image}')`;
      pieceEl.style.backgroundSize = '200% 200%';
      pieceEl.style.backgroundPosition = `${pc * 100}% ${pr * 100}%`;
      pieceEl.draggable = !solved;

      if (!solved) {
        pieceEl.addEventListener('click', () => {
          if (cleared || transitionTimer > 0) return;
          if (selectedSlot === null) {
            selectedSlot = slotIdx;
            sound.play('click');
            renderPieces(false);
          } else if (selectedSlot === slotIdx) {
            selectedSlot = null;
            sound.play('click');
            renderPieces(false);
          } else {
            swapSlots(selectedSlot, slotIdx);
          }
        });
        pieceEl.addEventListener('dragstart', (ev) => {
          ev.dataTransfer?.setData('text/plain', String(slotIdx));
          selectedSlot = slotIdx;
          pieceEl.classList.add('selected');
        });
        pieceEl.addEventListener('dragover', (ev) => ev.preventDefault());
        pieceEl.addEventListener('drop', (ev) => {
          ev.preventDefault();
          const from = Number(ev.dataTransfer?.getData('text/plain'));
          if (Number.isInteger(from) && from !== slotIdx) {
            swapSlots(from, slotIdx);
          }
        });
      }

      gridEl.appendChild(pieceEl);
    });
  }

  function swapSlots(a: number, b: number): void {
    if (cleared || transitionTimer > 0) return;
    [order[a], order[b]] = [order[b], order[a]];
    selectedSlot = null;
    sound.play('snap');

    if (order.every((v, i) => v === i)) {
      const item = items[puzzleIdx];
      sound.play('combo');
      onScoreDelta(150);
      if (item) store.unlockItem(item.id);
      renderPieces(true);

      const pop = document.createElement('div');
      pop.className = 'time-bonus-pop';
      pop.textContent = '✨ 完成！';
      gridEl.appendChild(pop);

      const rect = gridEl.getBoundingClientRect();
      ctx.fx.burstSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2, 24);

      if (puzzleIdx + 1 >= TARGET_PUZZLES) {
        cleared = true;
        transitionTimer = 0.65;
      } else {
        transitionTimer = 0.8;
      }
    } else {
      renderPieces(false);
    }
  }

  dealPuzzle();

  return {
    tick(dt: number) {
      if (transitionTimer > 0) {
        transitionTimer -= dt;
        if (transitionTimer <= 0) {
          if (cleared) {
            onClear(120);
          } else {
            puzzleIdx += 1;
            dealPuzzle();
          }
        }
      }
    },
    destroy() {
      // Nothing extra to detach
    },
  };
}

/* =========================================================
 * Mini-Game 3: Mini Bingo (3x3 exclusive to subject, 1 line clears)
 * ========================================================= */
function mountMiniBingo(
  host: HTMLElement,
  period: TimetablePeriod,
  ctx: ModeContext,
  onScoreDelta: (delta: number) => void,
  onClear: (bonus: number) => void
): MiniRoundController {
  const catItems = shuffle(getItemsByCategory(period.category));
  const cardItems = catItems.slice(0, 8);
  // Keep pool brisk and 100% exclusive to this category (8 card items + up to 2 extras)
  const drawPool = shuffle(catItems.slice(0, Math.min(catItems.length, 10)));

  interface Cell {
    item: SchoolItem | null;
    stamped: boolean;
    el: HTMLButtonElement | null;
  }

  const cells: Cell[] = [];
  let cursor = 0;
  for (let i = 0; i < 9; i++) {
    if (i === 4) {
      cells.push({ item: null, stamped: true, el: null });
    } else {
      cells.push({ item: cardItems[cursor++] ?? null, stamped: false, el: null });
    }
  }

  const drawnIds = new Set<string>();
  let spinning = false;
  let spinRemaining = 0;
  let spinTickAccum = 0;
  let spinCandidate: SchoolItem | null = null;
  let cleared = false;

  host.innerHTML = `
    <div class="bingo-layout">
      <aside class="bingo-caller-panel">
        <div class="bingo-roulette-box">
          <div class="bingo-draw-img-wrap">
            <img id="tt-bng-img" src="assets/sprites/mascot.webp" alt="ルーレット" />
          </div>
          <div class="bingo-draw-name" id="tt-bng-name">ルーレットを回そう！</div>
        </div>
        <div class="bingo-caller-msg" id="tt-bng-msg">1列そろえたらクリア！ルーレットを回してね！</div>
        <button class="btn btn-coral" id="tt-bng-spin" style="width:100%;">🎲 ルーレットを回す！</button>
      </aside>
      <div class="bingo-card-wrap">
        <div class="bingo-grid" id="tt-bng-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));"></div>
      </div>
    </div>
  `;

  const gridEl = host.querySelector<HTMLElement>('#tt-bng-grid')!;
  const drawImgEl = host.querySelector<HTMLImageElement>('#tt-bng-img')!;
  const drawNameEl = host.querySelector<HTMLElement>('#tt-bng-name')!;
  const msgEl = host.querySelector<HTMLElement>('#tt-bng-msg')!;
  const spinBtn = host.querySelector<HTMLButtonElement>('#tt-bng-spin')!;

  function refreshCallable(): void {
    cells.forEach((cell) => {
      if (!cell.el || !cell.item) return;
      cell.el.classList.toggle('callable', !cell.stamped && drawnIds.has(cell.item.id));
    });
  }

  function checkLine(): boolean {
    const lines = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ];
    for (const line of lines) {
      if (line.every((idx) => cells[idx]?.stamped)) {
        line.forEach((idx) => cells[idx].el?.classList.add('bingo-line'));
        return true;
      }
    }
    return false;
  }

  function onCellClick(idx: number): void {
    if (spinning || cleared) return;
    const cell = cells[idx];
    if (!cell || !cell.item || cell.stamped) return;
    if (!drawnIds.has(cell.item.id)) {
      sound.play('mismatch');
      msgEl.textContent = `「${cell.item.name}」はまだ出ていないよ！`;
      return;
    }

    cell.stamped = true;
    cell.el?.classList.remove('callable');
    cell.el?.classList.add('stamped');

    const stamp = document.createElement('div');
    stamp.className = 'bingo-stamp-mark';
    stamp.innerHTML = `<img src="assets/sprites/hanamaru.webp" alt="スタンプ" />`;
    cell.el?.appendChild(stamp);

    sound.play('stamp');
    onScoreDelta(100);
    store.unlockItem(cell.item.id);

    const rect = cell.el?.getBoundingClientRect();
    if (rect) ctx.fx.burstSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2, 16);

    refreshCallable();
    if (checkLine()) {
      cleared = true;
      spinBtn.disabled = true;
      msgEl.textContent = '🎉 BINGO!! 授業クリア！';
      onClear(150);
    } else {
      msgEl.textContent = 'ナイス！つぎのルーレットを回そう！';
    }
  }

  cells.forEach((cell, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bingo-cell' + (cell.stamped ? ' stamped' : '');
    if (!cell.item) {
      btn.innerHTML = `
        <img class="item-art" src="assets/sprites/hanamaru.webp" alt="FREE" draggable="false" />
        <div class="cell-label" style="color:#d84315;">★ FREE</div>
      `;
    } else {
      btn.innerHTML = `
        <img class="item-art" src="${cell.item.image}" alt="${cell.item.name}" draggable="false" />
        <div class="cell-label">${cell.item.name}</div>
      `;
      btn.addEventListener('click', () => onCellClick(idx));
    }
    cell.el = btn;
    gridEl.appendChild(btn);
  });

  function triggerSpin(): void {
    if (spinning || cleared) return;
    const unStampedDrawn = cells.find((c) => c.item && !c.stamped && drawnIds.has(c.item.id));
    if (unStampedDrawn?.item) {
      msgEl.textContent = `まだ「${unStampedDrawn.item.name}」にスタンプを押せるよ！`;
      sound.play('warn');
      refreshCallable();
      return;
    }

    const remaining = drawPool.filter((it) => !drawnIds.has(it.id));
    if (remaining.length === 0) return;

    spinning = true;
    spinRemaining = 0.55;
    spinTickAccum = 0;
    spinCandidate = remaining[Math.floor(Math.random() * remaining.length)];
    spinBtn.disabled = true;
    msgEl.textContent = '抽選中… なにが出るかな？';
  }

  function finishSpin(): void {
    spinning = false;
    const remaining = drawPool.filter((it) => !drawnIds.has(it.id));
    const chosen = remaining[Math.floor(Math.random() * remaining.length)] ?? spinCandidate;
    if (!chosen) return;

    drawnIds.add(chosen.id);
    drawImgEl.src = chosen.image;
    drawNameEl.textContent = chosen.name;

    const onCard = cells.some((c) => c.item?.id === chosen.id && !c.stamped);
    if (onCard) {
      sound.play('match');
      msgEl.textContent = `「${chosen.name}」があった！マスをタップしよう！`;
    } else {
      sound.play('click');
      msgEl.textContent = `「${chosen.name}」はカードにないよ。もういちど回そう！`;
    }
    spinBtn.disabled = false;
    refreshCallable();
  }

  spinBtn.addEventListener('click', triggerSpin);
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.code === 'Space' || e.code === 'Enter') && !spinning && !cleared) {
      e.preventDefault();
      triggerSpin();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  return {
    tick(dt: number) {
      if (spinning) {
        spinRemaining -= dt;
        spinTickAccum += dt;
        if (spinTickAccum >= 0.065) {
          spinTickAccum = 0;
          const remaining = drawPool.filter((it) => !drawnIds.has(it.id));
          if (remaining.length > 0) {
            spinCandidate = remaining[Math.floor(Math.random() * remaining.length)];
            drawImgEl.src = spinCandidate.image;
            drawNameEl.textContent = spinCandidate.name;
            sound.play('tick', 0.95 + Math.random() * 0.15);
          }
        }
        if (spinRemaining <= 0) {
          finishSpin();
        }
      }
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
