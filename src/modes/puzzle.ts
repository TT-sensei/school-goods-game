import { CATEGORY_MAP, getItemsByCategory, SCHOOL_ITEMS, shuffle } from '../data/items';
import { sound } from '../systems/audio';
import { store } from '../systems/storage';
import { SchoolItem } from '../types';
import { ModeContext, ModeController } from './memory';

export function mountPuzzleMode(ctx: ModeContext): ModeController {
  const INITIAL_TIME = 45;
  let timeLeft = INITIAL_TIME;
  let score = 0;
  let streak = 0;
  let solvedCount = 0;
  let gameOver = false;
  let transitionTimer = 0;
  let warnSecond = 10;

  let currentItem: SchoolItem | null = null;
  let itemQueue: SchoolItem[] = [];
  let cols = 2;
  let rows = 2;
  let order: number[] = []; // slotIndex -> correctPieceIndex
  let selectedSlot: number | null = null;
  let showColorHint = false;

  let gridEl: HTMLElement | null = null;
  let timerPillEl: HTMLElement | null = null;
  let timerValEl: HTMLElement | null = null;
  let scoreEl: HTMLElement | null = null;
  let streakEl: HTMLElement | null = null;
  let targetNameEl: HTMLElement | null = null;
  let hintImgEl: HTMLImageElement | null = null;
  let hintBtn: HTMLButtonElement | null = null;
  let modalEl: HTMLElement | null = null;
  let muteBtn: HTMLButtonElement | null = null;

  function buildShell(): void {
    const catMeta = CATEGORY_MAP[ctx.category] ?? CATEGORY_MAP.all;
    ctx.root.innerHTML = `
      <header class="hud-bar">
        <div class="hud-group">
          <button class="btn btn-sm" id="puz-back">◀ もどる</button>
          <span class="mode-title-badge">🧩 絵合わせタイムアタック</span>
          <span class="hud-pill" style="background:${catMeta.bgTint};border-color:${catMeta.borderColor};">${catMeta.icon} ${catMeta.label}</span>
        </div>
        <div class="hud-group">
          <span class="hud-pill" id="puz-timer-pill">⏱ のこり <strong id="puz-time">45.0</strong>秒</span>
          <span class="hud-pill">スコア <strong id="puz-score">0</strong></span>
          <span class="hud-pill">連続クリア <strong id="puz-streak">0</strong></span>
          <button class="btn btn-sm" id="puz-mute" aria-label="おと切り替え">${ctx.getMuteIcon()}</button>
        </div>
      </header>
      <div class="play-stage">
        <div class="puzzle-layout">
          <div class="puzzle-board-panel">
            <div class="puzzle-grid" id="puz-grid"></div>
          </div>
          <aside class="puzzle-side-panel">
            <div style="display:flex;flex-direction:column;gap:6px;flex:1;">
              <div style="font-size:12px;font-weight:900;color:#8a5a2b;">つくる学校グッズ</div>
              <h3 class="puzzle-target-name" id="puz-name">---</h3>
              <div class="puzzle-instruction">2つのピースをタップ（またはドラッグ）して入れかえよう！完成すると残り時間が増えるよ！</div>
              <button class="btn btn-sm btn-sky" id="puz-hint-btn" style="margin-top:4px;">👀 お手本を見る</button>
            </div>
            <div class="puzzle-hint-box">
              <img id="puz-hint-img" class="silhouette" src="assets/sprites/hanamaru.webp" alt="シルエット" />
            </div>
          </aside>
        </div>
      </div>
    `;

    gridEl = ctx.root.querySelector('#puz-grid');
    timerPillEl = ctx.root.querySelector('#puz-timer-pill');
    timerValEl = ctx.root.querySelector('#puz-time');
    scoreEl = ctx.root.querySelector('#puz-score');
    streakEl = ctx.root.querySelector('#puz-streak');
    targetNameEl = ctx.root.querySelector('#puz-name');
    hintImgEl = ctx.root.querySelector('#puz-hint-img');
    hintBtn = ctx.root.querySelector('#puz-hint-btn');
    muteBtn = ctx.root.querySelector('#puz-mute');

    ctx.root.querySelector('#puz-back')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });
    muteBtn?.addEventListener('click', () => {
      ctx.onToggleMute();
      if (muteBtn) muteBtn.textContent = ctx.getMuteIcon();
    });
    hintBtn?.addEventListener('click', () => {
      sound.play('click');
      showColorHint = !showColorHint;
      updateHintVisual();
    });
  }

  function startRun(): void {
    modalEl?.remove();
    modalEl = null;
    timeLeft = INITIAL_TIME;
    score = 0;
    streak = 0;
    solvedCount = 0;
    gameOver = false;
    transitionTimer = 0;
    warnSecond = 10;
    itemQueue = shuffle(getItemsByCategory(ctx.category));
    dealNextPuzzle();
    updateHud();
    ctx.onStateUpdate({ screen: 'playing', mode: 'puzzle', score: 0, streak: 0, timeLeft });
  }

  function dealNextPuzzle(): void {
    if (itemQueue.length === 0) {
      itemQueue = shuffle(getItemsByCategory(ctx.category));
    }
    currentItem = itemQueue.pop()!;
    selectedSlot = null;
    showColorHint = false;

    // 2x2 for first 3 puzzles, then 3x2 (6 pieces) for endless challenge!
    if (solvedCount < 3) {
      cols = 2;
      rows = 2;
    } else {
      cols = 3;
      rows = 2;
    }

    const total = cols * rows;
    const base = Array.from({ length: total }, (_, i) => i);
    // Guarantee scrambled (not already solved)
    let shuffled = shuffle(base);
    let guard = 0;
    while (shuffled.every((v, i) => v === i) && guard < 12) {
      shuffled = shuffle(base);
      guard++;
    }
    if (shuffled.every((v, i) => v === i)) {
      [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    }
    order = shuffled;

    if (targetNameEl) targetNameEl.textContent = currentItem.name;
    if (hintImgEl) hintImgEl.src = currentItem.image;
    updateHintVisual();
    renderPieces(false);
  }

  function updateHintVisual(): void {
    if (!hintImgEl || !hintBtn) return;
    hintImgEl.classList.toggle('silhouette', !showColorHint);
    hintBtn.textContent = showColorHint ? '🙈 シルエットに戻す' : '👀 お手本を見る';
  }

  function renderPieces(solved: boolean): void {
    if (!gridEl || !currentItem) return;
    gridEl.classList.toggle('solved', solved);
    gridEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    gridEl.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    gridEl.innerHTML = '';

    order.forEach((pieceIdx, slotIdx) => {
      const pr = Math.floor(pieceIdx / cols);
      const pc = pieceIdx % cols;
      const pieceEl = document.createElement('div');
      pieceEl.className = 'puzzle-piece';
      if (!solved && slotIdx === selectedSlot) pieceEl.classList.add('selected');
      if (!solved && pieceIdx === slotIdx) pieceEl.classList.add('correct-hint');

      const posX = cols > 1 ? (pc / (cols - 1)) * 100 : 50;
      const posY = rows > 1 ? (pr / (rows - 1)) * 100 : 50;

      pieceEl.style.backgroundImage = `url('${currentItem!.image}')`;
      pieceEl.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
      pieceEl.style.backgroundPosition = `${posX}% ${posY}%`;
      pieceEl.draggable = !solved;
      pieceEl.dataset.slot = String(slotIdx);

      if (!solved) {
        pieceEl.addEventListener('click', () => onSlotTap(slotIdx));
        pieceEl.addEventListener('dragstart', (ev) => {
          ev.dataTransfer?.setData('text/plain', String(slotIdx));
          selectedSlot = slotIdx;
          pieceEl.classList.add('selected');
        });
        pieceEl.addEventListener('dragover', (ev) => {
          ev.preventDefault();
        });
        pieceEl.addEventListener('drop', (ev) => {
          ev.preventDefault();
          const from = Number(ev.dataTransfer?.getData('text/plain'));
          if (Number.isInteger(from) && from !== slotIdx) {
            swapSlots(from, slotIdx);
          }
        });
      }

      gridEl!.appendChild(pieceEl);
    });
  }

  function onSlotTap(slotIdx: number): void {
    if (gameOver || transitionTimer > 0) return;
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
  }

  function swapSlots(a: number, b: number): void {
    if (gameOver || transitionTimer > 0) return;
    [order[a], order[b]] = [order[b], order[a]];
    selectedSlot = null;
    sound.play('snap');

    const isSolved = order.every((v, i) => v === i);
    if (isSolved) {
      onPuzzleSolved();
    } else {
      renderPieces(false);
    }
  }

  function onPuzzleSolved(): void {
    if (!currentItem) return;
    solvedCount += 1;
    streak += 1;
    const bonusSec = cols * rows >= 6 ? 8 : 6;
    timeLeft = Math.min(99, timeLeft + bonusSec);
    const pts = (cols * rows >= 6 ? 200 : 120) + streak * 25;
    score += pts;

    sound.play('combo', Math.min(1.25, 1 + streak * 0.03));
    store.unlockItem(currentItem.id);
    renderPieces(true);

    if (gridEl) {
      const pop = document.createElement('div');
      pop.className = 'time-bonus-pop';
      pop.textContent = `✨ 完成！ +${bonusSec}秒`;
      gridEl.appendChild(pop);

      const rect = gridEl.getBoundingClientRect();
      ctx.fx.burstSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2, 26);
    }

    transitionTimer = 0.85;
    updateHud();
  }

  function triggerGameOver(): void {
    gameOver = true;
    timeLeft = 0;
    store.recordPuzzleRun(score, streak);
    sound.play('fanfare');
    ctx.fx.burstConfetti(60);
    updateHud();
    ctx.onStateUpdate({ screen: 'gameover', score, streak, timeLeft: 0 });

    const best = store.getData().bestPuzzleScore;
    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.innerHTML = `
      <div class="modal-card">
        <img class="modal-art" src="assets/sprites/hanamaru.webp" alt="タイムアップ" />
        <h2>⏰ タイムアップ！</h2>
        <div style="font-size:15px;font-weight:800;color:#5b3d28;">
          たくさんの学校グッズを完成させたよ！
        </div>
        <div class="modal-stats">
          <div class="modal-stat-box"><div class="k">スコア</div><div class="v">${score}</div></div>
          <div class="modal-stat-box"><div class="k">完成した数</div><div class="v">${solvedCount}こ</div></div>
          <div class="modal-stat-box"><div class="k">ハイスコア</div><div class="v">${best}</div></div>
          <div class="modal-stat-box"><div class="k">コレクション</div><div class="v">${store.getUnlockedCount()} / ${SCHOOL_ITEMS.length}</div></div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-primary" id="puz-again">もういちど挑戦！</button>
          <button class="btn" id="puz-home">タイトルへ</button>
        </div>
      </div>
    `;
    modalEl.querySelector('#puz-again')?.addEventListener('click', () => {
      sound.play('click');
      startRun();
    });
    modalEl.querySelector('#puz-home')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });
    ctx.root.appendChild(modalEl);
  }

  function updateHud(): void {
    if (timerValEl) timerValEl.textContent = Math.max(0, timeLeft).toFixed(1);
    if (timerPillEl) timerPillEl.classList.toggle('timer-warn', timeLeft <= 10 && !gameOver);
    if (scoreEl) scoreEl.textContent = String(score);
    if (streakEl) streakEl.textContent = String(streak);
    ctx.onStateUpdate({
      score,
      streak,
      timeLeft: Math.round(timeLeft * 10) / 10,
      unlockedCount: store.getUnlockedCount(),
    });
  }

  buildShell();
  startRun();

  return {
    tick(dt: number) {
      if (gameOver) return;
      if (transitionTimer > 0) {
        transitionTimer -= dt;
        if (transitionTimer <= 0) {
          dealNextPuzzle();
        }
        return;
      }

      timeLeft -= dt;
      if (timeLeft <= 10 && Math.ceil(timeLeft) < warnSecond && timeLeft > 0) {
        warnSecond = Math.ceil(timeLeft);
        sound.play('warn');
      } else if (timeLeft > 10) {
        warnSecond = 10;
      }

      if (timeLeft <= 0) {
        triggerGameOver();
      } else {
        updateHud();
      }
    },
    destroy() {
      modalEl?.remove();
    },
  };
}
