import { CATEGORY_MAP, pickItemsForRound, SCHOOL_ITEMS, shuffle } from '../data/items';
import { sound } from '../systems/audio';
import { store } from '../systems/storage';
import { SchoolItem } from '../types';
import { ModeContext, ModeController } from './memory';

type BingoSize = 3 | 4;

interface BingoCell {
  item: SchoolItem | null; // null = center FREE square in 3x3
  stamped: boolean;
  inBingoLine: boolean;
  el: HTMLButtonElement | null;
}

export function mountBingoMode(ctx: ModeContext): ModeController {
  let gridSize: BingoSize = 3;
  let cells: BingoCell[] = [];
  let drawPool: SchoolItem[] = [];
  let drawnIds = new Set<string>();
  let drawnHistory: SchoolItem[] = [];
  let currentDrawn: SchoolItem | null = null;
  let spinning = false;
  let spinRemaining = 0;
  let spinTickAccum = 0;
  let spinCandidate: SchoolItem | null = null;
  let bingoLines = 0;
  let score = 0;
  let shownFirstBingoModal = false;
  let roundOver = false;

  let gridEl: HTMLElement | null = null;
  let drawImgEl: HTMLImageElement | null = null;
  let drawNameEl: HTMLElement | null = null;
  let msgEl: HTMLElement | null = null;
  let histEl: HTMLElement | null = null;
  let spinBtn: HTMLButtonElement | null = null;
  let lineCountEl: HTMLElement | null = null;
  let scoreEl: HTMLElement | null = null;
  let modalEl: HTMLElement | null = null;
  let muteBtn: HTMLButtonElement | null = null;

  function buildShell(): void {
    const catMeta = CATEGORY_MAP[ctx.category] ?? CATEGORY_MAP.all;
    ctx.root.innerHTML = `
      <header class="hud-bar">
        <div class="hud-group">
          <button class="btn btn-sm" id="bng-back">◀ もどる</button>
          <span class="mode-title-badge">🎯 学校ビンゴ</span>
          <span class="hud-pill" style="background:${catMeta.bgTint};border-color:${catMeta.borderColor};">${catMeta.icon} ${catMeta.label}</span>
        </div>
        <div class="hud-group">
          <span class="hud-pill">ビンゴ <strong id="bng-lines">0</strong>列</span>
          <span class="hud-pill">スコア <strong id="bng-score">0</strong></span>
          <button class="btn btn-sm" id="bng-mute" aria-label="おと切り替え">${ctx.getMuteIcon()}</button>
        </div>
      </header>
      <div class="play-stage">
        <div class="sub-toolbar">
          <button class="seg-btn ${gridSize === 3 ? 'active' : ''}" data-size="3">3×3 カード</button>
          <button class="seg-btn ${gridSize === 4 ? 'active' : ''}" data-size="4">4×4 カード</button>
          <button class="btn btn-sm btn-primary" id="bng-new">🔄 新しいカード</button>
        </div>
        <div class="bingo-layout">
          <aside class="bingo-caller-panel">
            <div class="bingo-roulette-box">
              <div class="bingo-draw-img-wrap">
                <img id="bng-draw-img" src="assets/sprites/riku.webp" alt="ルーレット" />
              </div>
              <div class="bingo-draw-name" id="bng-draw-name">ルーレットを回そう！</div>
            </div>
            <div class="bingo-caller-msg" id="bng-msg">「ルーレットを回す！」を押してスタート！</div>
            <button class="btn btn-coral" id="bng-spin" style="width:100%;">🎲 ルーレットを回す！</button>
            <div class="bingo-history" id="bng-hist" aria-label="これまでに出たグッズ"></div>
          </aside>
          <div class="bingo-card-wrap">
            <div class="bingo-grid" id="bng-grid"></div>
          </div>
        </div>
      </div>
    `;

    gridEl = ctx.root.querySelector('#bng-grid');
    drawImgEl = ctx.root.querySelector('#bng-draw-img');
    drawNameEl = ctx.root.querySelector('#bng-draw-name');
    msgEl = ctx.root.querySelector('#bng-msg');
    histEl = ctx.root.querySelector('#bng-hist');
    spinBtn = ctx.root.querySelector('#bng-spin');
    lineCountEl = ctx.root.querySelector('#bng-lines');
    scoreEl = ctx.root.querySelector('#bng-score');
    muteBtn = ctx.root.querySelector('#bng-mute');

    ctx.root.querySelector('#bng-back')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });
    muteBtn?.addEventListener('click', () => {
      ctx.onToggleMute();
      if (muteBtn) muteBtn.textContent = ctx.getMuteIcon();
    });
    ctx.root.querySelector('#bng-new')?.addEventListener('click', () => {
      sound.play('click');
      startCard();
    });
    ctx.root.querySelectorAll<HTMLButtonElement>('.seg-btn[data-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = Number(btn.dataset.size) as BingoSize;
        if (s === gridSize) return;
        sound.play('click');
        gridSize = s;
        ctx.root.querySelectorAll('.seg-btn[data-size]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        startCard();
      });
    });
    spinBtn?.addEventListener('click', () => triggerSpin());
  }

  function startCard(): void {
    modalEl?.remove();
    modalEl = null;
    spinning = false;
    spinRemaining = 0;
    currentDrawn = null;
    drawnIds.clear();
    drawnHistory = [];
    bingoLines = 0;
    score = 0;
    shownFirstBingoModal = false;
    roundOver = false;

    const totalSlots = gridSize * gridSize;
    const hasFreeCenter = gridSize === 3;
    const neededForCard = hasFreeCenter ? totalSlots - 1 : totalSlots;

    // Pick card items + extra decoy items for the roulette draw pool
    const poolSize = Math.min(SCHOOL_ITEMS.length, neededForCard + 7);
    const { items: poolItems, mixedInExtras } = pickItemsForRound(ctx.category, poolSize);
    const cardItems = shuffle(poolItems.slice(0, neededForCard));
    drawPool = shuffle([...poolItems]);

    cells = [];
    let itemCursor = 0;
    for (let i = 0; i < totalSlots; i++) {
      if (hasFreeCenter && i === 4) {
        cells.push({ item: null, stamped: true, inBingoLine: false, el: null });
      } else {
        cells.push({
          item: cardItems[itemCursor++] ?? null,
          stamped: false,
          inBingoLine: false,
          el: null,
        });
      }
    }

    if (drawImgEl) drawImgEl.src = 'assets/sprites/riku.webp';
    if (drawNameEl) drawNameEl.textContent = 'ルーレットを回そう！';
    if (msgEl) msgEl.textContent = mixedInExtras ? 'このカテゴリだけでは足りないので、ほかのカテゴリのグッズも混ざっているよ。出たグッズがカードにあったらタップしてね！' : '出たグッズがカードにあったらタップしてね！';
    if (histEl) histEl.innerHTML = '';
    if (spinBtn) spinBtn.disabled = false;

    renderGrid();
    updateHud();
    ctx.onStateUpdate({ screen: 'playing', mode: 'bingo', score: 0, streak: 0 });
  }

  function renderGrid(): void {
    if (!gridEl) return;
    gridEl.style.gridTemplateColumns = `repeat(${gridSize}, minmax(0, 1fr))`;
    gridEl.style.gridTemplateRows = `repeat(${gridSize}, minmax(0, 1fr))`;
    gridEl.innerHTML = '';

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
      gridEl!.appendChild(btn);
    });
  }

  function triggerSpin(): void {
    if (spinning || roundOver) return;
    const remaining = drawPool.filter((it) => !drawnIds.has(it.id));
    if (remaining.length === 0) {
      if (msgEl) msgEl.textContent = 'すべてのグッズが出ました！新しいカードで遊ぼう！';
      if (spinBtn) spinBtn.disabled = true;
      return;
    }

    // Also make sure if player forgot to stamp an already drawn item on card, we remind them gently or auto-highlight
    const unStampedDrawn = cells.find((c) => c.item && !c.stamped && drawnIds.has(c.item.id));
    if (unStampedDrawn && unStampedDrawn.item) {
      if (msgEl) msgEl.textContent = `まだ「${unStampedDrawn.item.name}」にスタンプを押せるよ！タップしてね！`;
      sound.play('warn');
      refreshCallableHighlights();
      return;
    }

    spinning = true;
    spinRemaining = 0.72;
    spinTickAccum = 0;
    spinCandidate = remaining[Math.floor(Math.random() * remaining.length)];
    if (spinBtn) spinBtn.disabled = true;
    if (msgEl) msgEl.textContent = '抽選中… なにが出るかな？';
  }

  function finishSpin(): void {
    spinning = false;
    const remaining = drawPool.filter((it) => !drawnIds.has(it.id));
    const chosen = remaining[Math.floor(Math.random() * remaining.length)] ?? spinCandidate;
    if (!chosen) return;

    currentDrawn = chosen;
    drawnIds.add(chosen.id);
    drawnHistory.unshift(chosen);

    if (drawImgEl) drawImgEl.src = chosen.image;
    if (drawNameEl) drawNameEl.textContent = chosen.name;

    if (histEl) {
      const chip = document.createElement('div');
      chip.className = 'bingo-hist-chip';
      chip.title = chosen.name;
      chip.innerHTML = `<img src="${chosen.image}" alt="${chosen.name}" />`;
      histEl.prepend(chip);
    }

    const onCard = cells.some((c) => c.item?.id === chosen.id && !c.stamped);
    if (onCard) {
      sound.play('match');
      if (msgEl) msgEl.textContent = `「${chosen.name}」があった！カードのマスをタップしてね！`;
    } else {
      sound.play('click');
      if (msgEl) msgEl.textContent = `「${chosen.name}」はカードにないよ。もういちど回そう！`;
    }

    if (spinBtn) spinBtn.disabled = false;
    refreshCallableHighlights();
  }

  function refreshCallableHighlights(): void {
    cells.forEach((cell) => {
      if (!cell.el || !cell.item) return;
      const canStamp = !cell.stamped && drawnIds.has(cell.item.id);
      cell.el.classList.toggle('callable', canStamp);
    });
  }

  function onCellClick(idx: number): void {
    if (spinning || roundOver) return;
    const cell = cells[idx];
    if (!cell || !cell.item || cell.stamped) return;

    if (!drawnIds.has(cell.item.id)) {
      sound.play('mismatch');
      if (msgEl) msgEl.textContent = `「${cell.item.name}」はまだ出ていないよ！`;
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
    score += 100;
    store.unlockItem(cell.item.id);

    const rect = cell.el?.getBoundingClientRect();
    if (rect) ctx.fx.burstSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2, 16);

    checkBingoLines();
    updateHud();
    refreshCallableHighlights();

    if (msgEl && !shownFirstBingoModal) {
      msgEl.textContent = `ナイス！つぎのルーレットを回そう！`;
    }
  }

  function checkBingoLines(): void {
    const n = gridSize;
    const lines: number[][] = [];
    for (let r = 0; r < n; r++) {
      lines.push(Array.from({ length: n }, (_, c) => r * n + c));
    }
    for (let c = 0; c < n; c++) {
      lines.push(Array.from({ length: n }, (_, r) => r * n + c));
    }
    lines.push(Array.from({ length: n }, (_, i) => i * n + i));
    lines.push(Array.from({ length: n }, (_, i) => i * n + (n - 1 - i)));

    let completed = 0;
    const highlighted = new Set<number>();
    for (const line of lines) {
      if (line.every((idx) => cells[idx]?.stamped)) {
        completed += 1;
        line.forEach((idx) => highlighted.add(idx));
      }
    }

    cells.forEach((c, i) => {
      c.inBingoLine = highlighted.has(i);
      c.el?.classList.toggle('bingo-line', c.inBingoLine);
    });

    if (completed > bingoLines) {
      const gained = completed - bingoLines;
      bingoLines = completed;
      score += gained * 500;
      store.recordBingoWin(bingoLines);
      sound.play('fanfare');
      ctx.fx.burstConfetti(90);

      if (!shownFirstBingoModal) {
        shownFirstBingoModal = true;
        showBingoModal();
      } else if (msgEl) {
        msgEl.textContent = `🎉 ${bingoLines}列ビンゴ達成！すごい！！`;
      }
    }
  }

  function showBingoModal(): void {
    ctx.onStateUpdate({ screen: 'gameover', score, streak: bingoLines });
    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.innerHTML = `
      <div class="modal-card">
        <img class="modal-art" src="assets/sprites/hanamaru.webp" alt="ビンゴ！" />
        <h2>🎉 BINGO!! おめでとう！</h2>
        <div style="font-size:15px;font-weight:800;color:#5b3d28;">
          たて・よこ・ななめのラインがそろったよ！<br/>このまま続けてダブルビンゴもねらえるよ！
        </div>
        <div class="modal-stats">
          <div class="modal-stat-box"><div class="k">ビンゴ列数</div><div class="v">${bingoLines}列</div></div>
          <div class="modal-stat-box"><div class="k">スコア</div><div class="v">${score}</div></div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-leaf" id="bng-continue">つづけて遊ぶ</button>
          <button class="btn btn-primary" id="bng-replay">新しいカード</button>
          <button class="btn" id="bng-home">タイトルへ</button>
        </div>
      </div>
    `;
    modalEl.querySelector('#bng-continue')?.addEventListener('click', () => {
      sound.play('click');
      modalEl?.remove();
      modalEl = null;
      ctx.onStateUpdate({ screen: 'playing' });
      if (msgEl) msgEl.textContent = 'ダブルビンゴ・トリプルビンゴをねらおう！';
    });
    modalEl.querySelector('#bng-replay')?.addEventListener('click', () => {
      sound.play('click');
      startCard();
    });
    modalEl.querySelector('#bng-home')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });
    ctx.root.appendChild(modalEl);
  }

  function updateHud(): void {
    if (lineCountEl) lineCountEl.textContent = String(bingoLines);
    if (scoreEl) scoreEl.textContent = String(score);
    ctx.onStateUpdate({
      score,
      streak: bingoLines,
      unlockedCount: store.getUnlockedCount(),
    });
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      if (!modalEl && !spinning) {
        e.preventDefault();
        triggerSpin();
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  buildShell();
  startCard();

  return {
    tick(dt: number) {
      if (spinning) {
        spinRemaining -= dt;
        spinTickAccum += dt;
        if (spinTickAccum >= 0.075) {
          spinTickAccum = 0;
          const remaining = drawPool.filter((it) => !drawnIds.has(it.id));
          if (remaining.length > 0) {
            spinCandidate = remaining[Math.floor(Math.random() * remaining.length)];
            if (drawImgEl) drawImgEl.src = spinCandidate.image;
            if (drawNameEl) drawNameEl.textContent = spinCandidate.name;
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
      modalEl?.remove();
    },
  };
}
