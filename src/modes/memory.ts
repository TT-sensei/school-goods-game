import { CATEGORY_MAP, pickItemsForRound, shuffle } from '../data/items';
import { sound } from '../systems/audio';
import { FxCanvas } from '../systems/fxCanvas';
import { store } from '../systems/storage';
import { CategoryId, GameRuntimeState, SchoolItem } from '../types';

export interface ModeContext {
  root: HTMLElement;
  category: CategoryId;
  fx: FxCanvas;
  onBackToTitle: () => void;
  onToggleMute: () => void;
  onStateUpdate: (patch: Partial<GameRuntimeState>) => void;
  getMuteIcon: () => string;
}

export interface ModeController {
  tick(dt: number): void;
  destroy(): void;
}

type GridPreset = '4x3' | '4x4' | '6x4';

interface MemoryCard {
  uid: number;
  item: SchoolItem;
  flipped: boolean;
  matched: boolean;
  el: HTMLButtonElement | null;
}

const PRESETS: Record<GridPreset, { cols: number; rows: number; pairs: number; label: string }> = {
  '4x3': { cols: 4, rows: 3, pairs: 6, label: 'かんたん 4×3' },
  '4x4': { cols: 4, rows: 4, pairs: 8, label: 'ふつう 4×4' },
  '6x4': { cols: 6, rows: 4, pairs: 12, label: 'むずかしい 6×4' },
};

export function mountMemoryMode(ctx: ModeContext): ModeController {
  let preset: GridPreset = '4x3';
  let cards: MemoryCard[] = [];
  let flippedIndices: number[] = [];
  let lockTimer = 0;
  let pendingMismatch: [number, number] | null = null;
  let moves = 0;
  let matches = 0;
  let combo = 0;
  let maxCombo = 0;
  let score = 0;
  let elapsed = 0;
  let cleared = false;
  let mixedNotice = false;

  let boardEl: HTMLElement | null = null;
  let scoreEl: HTMLElement | null = null;
  let comboEl: HTMLElement | null = null;
  let movesEl: HTMLElement | null = null;
  let timerEl: HTMLElement | null = null;
  let modalEl: HTMLElement | null = null;
  let muteBtn: HTMLButtonElement | null = null;

  function buildShell(): void {
    const catMeta = CATEGORY_MAP[ctx.category] ?? CATEGORY_MAP.all;
    ctx.root.innerHTML = `
      <header class="hud-bar">
        <div class="hud-group">
          <button class="btn btn-sm" id="mem-back">◀ もどる</button>
          <span class="mode-title-badge">🃏 神経衰弱</span>
          <span class="hud-pill" style="background:${catMeta.bgTint};border-color:${catMeta.borderColor};">${catMeta.icon} ${catMeta.label}</span>
        </div>
        <div class="hud-group">
          <span class="hud-pill">スコア <strong id="mem-score">0</strong></span>
          <span class="hud-pill">コンボ <strong id="mem-combo">0</strong></span>
          <span class="hud-pill">めくり <strong id="mem-moves">0</strong></span>
          <span class="hud-pill">⏱ <strong id="mem-time">0:00</strong></span>
          <button class="btn btn-sm" id="mem-mute" aria-label="おと切り替え">${ctx.getMuteIcon()}</button>
        </div>
      </header>
      <div class="play-stage">
        <div class="sub-toolbar" id="mem-presets">
          ${(['4x3', '4x4', '6x4'] as GridPreset[])
            .map(
              (p) =>
                `<button class="seg-btn ${p === preset ? 'active' : ''}" data-preset="${p}">${PRESETS[p].label}</button>`
            )
            .join('')}
          <button class="btn btn-sm btn-primary" id="mem-restart">🔄 やりなおす</button>
        </div>
        <div id="mem-mixed-note" style="font-size:12px;font-weight:800;color:#fffef5;background:rgba(58,38,24,0.72);padding:3px 10px;border-radius:999px;display:none;"></div>
        <div class="memory-board" id="mem-board"></div>
      </div>
    `;

    boardEl = ctx.root.querySelector('#mem-board');
    scoreEl = ctx.root.querySelector('#mem-score');
    comboEl = ctx.root.querySelector('#mem-combo');
    movesEl = ctx.root.querySelector('#mem-moves');
    timerEl = ctx.root.querySelector('#mem-time');
    muteBtn = ctx.root.querySelector('#mem-mute');

    ctx.root.querySelector('#mem-back')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });
    muteBtn?.addEventListener('click', () => {
      ctx.onToggleMute();
      if (muteBtn) muteBtn.textContent = ctx.getMuteIcon();
    });
    ctx.root.querySelector('#mem-restart')?.addEventListener('click', () => {
      sound.play('click');
      startRound();
    });
    ctx.root.querySelectorAll<HTMLButtonElement>('#mem-presets .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.preset as GridPreset;
        if (!next || next === preset) return;
        sound.play('click');
        preset = next;
        ctx.root.querySelectorAll('#mem-presets .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        startRound();
      });
    });
  }

  function startRound(): void {
    modalEl?.remove();
    modalEl = null;
    const cfg = PRESETS[preset];
    const { items, mixedInExtras } = pickItemsForRound(ctx.category, cfg.pairs);
    mixedNotice = mixedInExtras;

    const noteEl = ctx.root.querySelector<HTMLElement>('#mem-mixed-note');
    if (noteEl) {
      if (mixedNotice) {
        noteEl.textContent = '※ ペア数を合わせるため、ほかの教科のグッズもミックスしています';
        noteEl.style.display = 'inline-block';
      } else {
        noteEl.style.display = 'none';
      }
    }

    const deck: SchoolItem[] = shuffle([...items, ...items]);
    cards = deck.map((item, idx) => ({
      uid: idx,
      item,
      flipped: false,
      matched: false,
      el: null,
    }));

    flippedIndices = [];
    lockTimer = 0;
    pendingMismatch = null;
    moves = 0;
    matches = 0;
    combo = 0;
    maxCombo = 0;
    score = 0;
    elapsed = 0;
    cleared = false;

    renderBoard();
    updateHud();
    ctx.onStateUpdate({ screen: 'playing', mode: 'memory', score: 0, streak: 0, timeLeft: 0 });
  }

  function renderBoard(): void {
    if (!boardEl) return;
    const cfg = PRESETS[preset];
    const isPortrait = window.innerHeight > window.innerWidth;
    const cols = isPortrait && preset === '6x4' ? 4 : isPortrait && preset === '4x3' ? 3 : cfg.cols;
    const rows = Math.ceil(cards.length / cols);

    boardEl.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    boardEl.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    boardEl.innerHTML = '';

    cards.forEach((card, idx) => {
      const cat = CATEGORY_MAP[card.item.category] ?? CATEGORY_MAP.all;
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
      btn.addEventListener('click', () => onCardClick(idx));
      card.el = btn;
      boardEl!.appendChild(btn);
    });
  }

  function onCardClick(idx: number): void {
    if (cleared || lockTimer > 0) return;
    const card = cards[idx];
    if (!card || card.flipped || card.matched) return;

    sound.play('flip');
    card.flipped = true;
    card.el?.classList.add('flipped');
    flippedIndices.push(idx);

    if (flippedIndices.length === 2) {
      moves += 1;
      const [i1, i2] = flippedIndices;
      const c1 = cards[i1];
      const c2 = cards[i2];

      if (c1.item.id === c2.item.id) {
        c1.matched = true;
        c2.matched = true;
        c1.el?.classList.add('matched');
        c2.el?.classList.add('matched');
        flippedIndices = [];
        matches += 1;
        combo += 1;
        if (combo > maxCombo) maxCombo = combo;
        const pts = 100 + (combo - 1) * 50;
        score += pts;

        if (combo >= 2) {
          sound.play('combo', Math.min(1.25, 1 + (combo - 2) * 0.06));
        } else {
          sound.play('match');
        }

        const r1 = c1.el?.getBoundingClientRect();
        const r2 = c2.el?.getBoundingClientRect();
        if (r1) ctx.fx.burstSparkles(r1.left + r1.width / 2, r1.top + r1.height / 2, 14);
        if (r2) ctx.fx.burstSparkles(r2.left + r2.width / 2, r2.top + r2.height / 2, 14);

        store.unlockItem(c1.item.id);
        updateHud();

        if (matches === PRESETS[preset].pairs) {
          onClear();
        }
      } else {
        combo = 0;
        pendingMismatch = [i1, i2];
        lockTimer = 0.72;
        sound.play('mismatch');
        c1.el?.classList.add('shake');
        c2.el?.classList.add('shake');
        updateHud();
      }
    }
  }

  function onClear(): void {
    cleared = true;
    const timeBonus = Math.max(0, Math.round((90 - elapsed) * 5));
    score += timeBonus;
    store.recordMemoryScore(score);
    sound.play('fanfare');
    ctx.fx.burstConfetti(85);
    updateHud();
    ctx.onStateUpdate({ screen: 'gameover', score, streak: maxCombo });

    const rank =
      moves <= PRESETS[preset].pairs * 1.45
        ? '💮 はなまる満点！'
        : moves <= PRESETS[preset].pairs * 2.1
          ? '⭐ たいへんよくできました！'
          : '🌟 よくできました！';

    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.innerHTML = `
      <div class="modal-card">
        <img class="modal-art" src="assets/sprites/hanamaru.webp" alt="はなまる" />
        <h2>クリアおめでとう！</h2>
        <div style="font-size:16px;font-weight:900;color:#c84b18;">${rank}</div>
        <div class="modal-stats">
          <div class="modal-stat-box"><div class="k">スコア</div><div class="v">${score}</div></div>
          <div class="modal-stat-box"><div class="k">さいだいコンボ</div><div class="v">${maxCombo}</div></div>
          <div class="modal-stat-box"><div class="k">めくり回数</div><div class="v">${moves}回</div></div>
          <div class="modal-stat-box"><div class="k">クリアタイム</div><div class="v">${formatTime(elapsed)}</div></div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-primary" id="mem-again">もういちど遊ぶ</button>
          <button class="btn" id="mem-home">タイトルへ</button>
        </div>
      </div>
    `;
    modalEl.querySelector('#mem-again')?.addEventListener('click', () => {
      sound.play('click');
      startRound();
    });
    modalEl.querySelector('#mem-home')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });
    ctx.root.appendChild(modalEl);
  }

  function updateHud(): void {
    if (scoreEl) scoreEl.textContent = String(score);
    if (comboEl) comboEl.textContent = String(combo);
    if (movesEl) movesEl.textContent = String(moves);
    if (timerEl) timerEl.textContent = formatTime(elapsed);
    ctx.onStateUpdate({
      score,
      streak: combo,
      unlockedCount: store.getUnlockedCount(),
    });
  }

  function formatTime(sec: number): string {
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  }

  const onResize = () => {
    if (!cleared) renderBoardStatePreserve();
  };

  function renderBoardStatePreserve(): void {
    if (!boardEl) return;
    const cfg = PRESETS[preset];
    const isPortrait = window.innerHeight > window.innerWidth;
    const cols = isPortrait && preset === '6x4' ? 4 : isPortrait && preset === '4x3' ? 3 : cfg.cols;
    const rows = Math.ceil(cards.length / cols);
    boardEl.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    boardEl.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
  }

  window.addEventListener('resize', onResize);
  buildShell();
  startRound();

  return {
    tick(dt: number) {
      if (!cleared) {
        elapsed += dt;
        if (timerEl) timerEl.textContent = formatTime(elapsed);
      }
      if (lockTimer > 0) {
        lockTimer -= dt;
        if (lockTimer <= 0 && pendingMismatch) {
          const [i1, i2] = pendingMismatch;
          for (const idx of [i1, i2]) {
            const c = cards[idx];
            if (c) {
              c.flipped = false;
              c.el?.classList.remove('flipped', 'shake');
            }
          }
          flippedIndices = [];
          pendingMismatch = null;
        }
      }
    },
    destroy() {
      window.removeEventListener('resize', onResize);
      modalEl?.remove();
    },
  };
}
