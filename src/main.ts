import { CATEGORIES, CATEGORY_GROUPS, CATEGORY_MAP, ITEM_MAP, SCHOOL_ITEMS } from './data/items';
import { getTodayDateKey, getTodayTimetable } from './data/timetable';
import { mountBingoMode } from './modes/bingo';
import { mountCollectionMode } from './modes/collection';
import { ModeContext, ModeController, mountMemoryMode } from './modes/memory';
import { mountPuzzleMode } from './modes/puzzle';
import { mountTimetableMode } from './modes/timetable';
import { sound } from './systems/audio';
import { FxCanvas } from './systems/fxCanvas';
import { store } from './systems/storage';
import { CategoryGroupId, CategoryId, GameMode, GameRuntimeState } from './types';

class SchoolGameApp {
  private uiRoot: HTMLElement;
  private toastLayer: HTMLElement;
  private fx: FxCanvas;
  private activeController: ModeController | null = null;
  private selectedCategory: CategoryId = 'all';
  private activeGroupTab: CategoryGroupId = 'subjects';
  private paused = false;
  private lastTs = 0;
  private rafId = 0;
  private audioUnlocked = false;

  public state: GameRuntimeState = {
    screen: 'title',
    mode: 'title',
    category: 'all',
    score: 0,
    lives: 3,
    timeLeft: 0,
    streak: 0,
    unlockedCount: 0,
    totalItems: SCHOOL_ITEMS.length,
    muted: false,
    player: { x: 0, y: 0 },
  };

  constructor() {
    const uiRoot = document.getElementById('ui-root');
    const toastLayer = document.getElementById('toast-layer');
    const canvas = document.getElementById('fx-canvas') as HTMLCanvasElement | null;
    if (!uiRoot || !toastLayer || !canvas) {
      throw new Error('Required DOM containers missing');
    }
    this.uiRoot = uiRoot;
    this.toastLayer = toastLayer;
    this.fx = new FxCanvas(canvas);
  }

  async boot(): Promise<void> {
    await store.init();
    this.state.unlockedCount = store.getUnlockedCount();
    this.state.muted = sound.isMuted();

    store.setOnUnlock((itemId, isNew) => {
      this.state.unlockedCount = store.getUnlockedCount();
      if (isNew) {
        const item = ITEM_MAP[itemId];
        if (item) {
          sound.play('unlock');
          this.showToast(item.image, `✨ 教室コレクションに追加！「${item.name}」`);
        }
      }
    });

    const unlockOnce = () => {
      if (this.audioUnlocked) return;
      this.audioUnlocked = true;
      void sound.initAndUnlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (this.state.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        void sound.initAndUnlock();
        sound.play('click');
        this.startMode('memory');
      }
    });
    window.addEventListener('resize', () => this.fx.resize());

    this.registerWindowHandle();
    this.showTitle();
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  private registerWindowHandle(): void {
    window.game = {
      state: this.state,
      sim: (seconds: number) => {
        const step = 1 / 60;
        let rem = Math.max(0, seconds);
        while (rem > 0) {
          const dt = Math.min(step, rem);
          this.step(dt);
          rem -= dt;
        }
        this.fx.render();
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
        this.lastTs = performance.now();
      },
      startMode: (mode: GameMode) => {
        if (mode === 'title') this.showTitle();
        else this.startMode(mode);
      },
    };
  }

  private loop(ts: number): void {
    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    if (!this.paused) {
      this.step(dt);
    }
    this.fx.render();
    this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
  }

  private step(dt: number): void {
    this.fx.step(dt);
    this.activeController?.tick(dt);
  }

  private getMuteIcon(): string {
    return sound.isMuted() ? '🔇 おとOFF' : '🔊 おとON';
  }

  private handleToggleMute(): void {
    const muted = sound.toggleMute();
    this.state.muted = muted;
  }

  private showToast(imgSrc: string, text: string): void {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<img src="${imgSrc}" alt="" /><span>${text}</span>`;
    this.toastLayer.appendChild(el);
    window.setTimeout(() => {
      el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(10px)';
      window.setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  private teardownMode(): void {
    this.activeController?.destroy();
    this.activeController = null;
  }

  public showTitle(): void {
    this.teardownMode();
    this.state.screen = 'title';
    this.state.mode = 'title';
    this.state.score = 0;
    this.state.streak = 0;
    this.state.timeLeft = 0;
    this.state.unlockedCount = store.getUnlockedCount();

    if (this.selectedCategory !== 'all') {
      const selGroup = CATEGORY_MAP[this.selectedCategory]?.group;
      if (selGroup) this.activeGroupTab = selGroup;
    }

    const unlocked = store.getUnlockedCount();
    const total = SCHOOL_ITEMS.length;
    const recentNew = store.getRecentlyUnlockedCount();
    const todaySchedule = getTodayTimetable();
    const todayDone = store.isTimetableCompletedToday(getTodayDateKey());
    const allCat = CATEGORY_MAP.all;

    this.uiRoot.innerHTML = `
      <div class="title-top-actions">
        <button class="btn btn-sm" id="title-mute" aria-label="おと切り替え">${this.getMuteIcon()}</button>
      </div>
      <main class="title-screen">
        <section class="title-hero">
          <img class="title-mascot" src="assets/sprites/mascot.webp" alt="案内役の小学生" draggable="false" />
          <div class="title-heading-wrap">
            <span class="title-kicker">🏫 小学生の学校グッズ大集合！</span>
            <h1 class="title-main">学校グッズ神経衰弱＆ビンゴ</h1>
            <p class="title-sub">国語・書写や算数などの教科から、学校生活・自然・社会・世界のグッズまで全${total}種類！遊んで教室に飾ろう！</p>
            <div class="tt-pills"><span class="tt-pill">小学1〜6年生 生活・学校生活</span><span class="tt-pill">TT-sensei</span></div>
            <div class="tt-guide"><img src="https://tt-sensei.github.io/navi-character-/assets/web/characters/riku/expressions/01-normal-smile.webp" alt="りく" onerror="this.style.display='none'"><span>りくだよ。学校のどうぐ、どれだけ知ってる？神経衰弱とビンゴで集めて、教室に飾ろう。</span></div>
          </div>
        </section>

        <section class="category-strip" aria-label="カテゴリえらび">
          <div class="category-groups-row">
            <span class="category-strip-label">📚 カテゴリ：</span>
            <button type="button" class="cat-pill cat-pill-all ${this.selectedCategory === 'all' ? 'active' : ''}" data-cat="all" id="title-cat-all" style="--cat-color:${allCat.color};">
              ${allCat.icon} ${allCat.label}
            </button>
            <span class="cat-group-sep" aria-hidden="true"></span>
            <div class="cat-group-tabs" role="tablist" aria-label="カテゴリグループ">
              ${CATEGORY_GROUPS.map((g) => {
                const isTabActive = g.id === this.activeGroupTab;
                const hasSelected =
                  this.selectedCategory !== 'all' &&
                  CATEGORY_MAP[this.selectedCategory]?.group === g.id;
                return `
                  <button type="button" role="tab" aria-selected="${isTabActive}" class="cat-group-tab ${isTabActive ? 'active' : ''} ${hasSelected ? 'has-selected' : ''}" data-group="${g.id}" style="--grp-color:${g.color};--grp-bg:${g.bgTint};">
                    ${g.icon} ${g.label}
                  </button>`;
              }).join('')}
            </div>
            <span class="cat-selected-indicator" id="title-cat-indicator" aria-live="polite"></span>
          </div>
          <div class="category-pills-wrap" id="title-cat-pills" role="tabpanel"></div>
        </section>

        <section class="mode-grid" aria-label="あそびかた選択">
          <button type="button" class="mode-card mode-card-timetable" data-mode="timetable" id="start-timetable">
            <div class="mode-card-preview" style="background:#fff4d4;">
              <img src="${ITEM_MAP.renrakuchou.image}" alt="時間割モード" draggable="false" />
            </div>
            <div class="mode-card-body">
              <div class="mode-card-title">📅 時間割モード</div>
              <div class="mode-card-desc">今日の時間割にそって1時間目から順番にチャレンジ！はなまるを集めよう！</div>
              <span class="mode-card-badge" style="background:${todayDone ? '#2fa857' : '#d96b27'};">
                ${todayDone ? `💮 ${todaySchedule.dayName}クリア済!` : `${todaySchedule.isSpecial ? '🌟 特別' : todaySchedule.dayName}の時間割`}
              </span>
            </div>
          </button>

          <button type="button" class="mode-card" data-mode="memory" id="start-memory">
            <div class="mode-card-preview" style="background:#ffe8ee;">
              <img src="${ITEM_MAP.mishin.image}" alt="神経衰弱" draggable="false" />
            </div>
            <div class="mode-card-title">神経衰弱</div>
            <div class="mode-card-desc">おなじ学校グッズのペアをみつけよう！コンボで高スコア！</div>
            <span class="mode-card-badge" style="background:#e85675;">4×3 / 4×4 / 6×4</span>
          </button>

          <button type="button" class="mode-card" data-mode="bingo" id="start-bingo">
            <div class="mode-card-preview" style="background:#e3f3ff;">
              <img src="${ITEM_MAP.kenban_harmonica.image}" alt="学校ビンゴ" draggable="false" />
            </div>
            <div class="mode-card-title">学校ビンゴ</div>
            <div class="mode-card-desc">ルーレットで出たどうぐにスタンプ！1列そろえてビンゴ！</div>
            <span class="mode-card-badge" style="background:#2e90e8;">3×3 / 4×4</span>
          </button>

          <button type="button" class="mode-card" data-mode="puzzle" id="start-puzzle">
            <div class="mode-card-preview" style="background:#fff2dc;">
              <img src="${ITEM_MAP.palette_mizuire.image}" alt="絵合わせタイムアタック" draggable="false" />
            </div>
            <div class="mode-card-title">絵合わせアタック</div>
            <div class="mode-card-desc">バラバラのピースを完成させてタイム延長！エンドレス挑戦！</div>
            <span class="mode-card-badge" style="background:#ef8b1e;">エンドレス</span>
          </button>

          <button type="button" class="mode-card" data-mode="collection" id="start-collection">
            <div class="mode-card-preview" style="background:#e4f9eb;">
              <img src="${ITEM_MAP.tobibako.image}" alt="教室コレクション" draggable="false" />
            </div>
            <div class="mode-card-title">教室コレクション</div>
            <div class="mode-card-desc">集めた学校グッズが黒板やロッカーにどんどん飾られるよ！</div>
            <span class="mode-card-badge" style="background:#2fa857;">${unlocked} / ${total} 個${recentNew > 0 ? ` ✨+${recentNew}NEW!` : store.isUnlockAll() ? ' 🔓全解放' : ''}</span>
          </button>
        </section>
      </main>
    `;

    const muteBtn = this.uiRoot.querySelector<HTMLButtonElement>('#title-mute');
    muteBtn?.addEventListener('click', () => {
      this.handleToggleMute();
      muteBtn.textContent = this.getMuteIcon();
    });

    const renderTitleCategoryPills = () => {
      const pillsWrap = this.uiRoot.querySelector<HTMLElement>('#title-cat-pills');
      const allBtn = this.uiRoot.querySelector<HTMLButtonElement>('#title-cat-all');
      const indicator = this.uiRoot.querySelector<HTMLElement>('#title-cat-indicator');
      if (!pillsWrap) return;

      allBtn?.classList.toggle('active', this.selectedCategory === 'all');

      const selectedMeta = CATEGORY_MAP[this.selectedCategory];
      const selectedGroupId = this.selectedCategory === 'all' ? null : selectedMeta?.group ?? null;

      this.uiRoot.querySelectorAll<HTMLButtonElement>('.cat-group-tab').forEach((tab) => {
        const gId = tab.dataset.group as CategoryGroupId;
        const isActive = gId === this.activeGroupTab;
        tab.classList.toggle('active', isActive);
        tab.setAttribute('aria-selected', String(isActive));
        tab.classList.toggle('has-selected', selectedGroupId === gId);
      });

      if (indicator) {
        if (this.selectedCategory !== 'all' && selectedMeta && selectedGroupId !== this.activeGroupTab) {
          indicator.textContent = `選択中: ${selectedMeta.icon} ${selectedMeta.shortLabel}`;
          indicator.style.background = selectedMeta.bgTint;
          indicator.style.borderColor = selectedMeta.borderColor;
          indicator.style.display = 'inline-flex';
        } else {
          indicator.style.display = 'none';
        }
      }

      const groupCats = CATEGORIES.filter((c) => c.group === this.activeGroupTab);
      pillsWrap.innerHTML = groupCats
        .map(
          (c) => `
          <button type="button" class="cat-pill ${c.id === this.selectedCategory ? 'active' : ''}" data-cat="${c.id}" style="--cat-color:${c.color};">
            ${c.icon} ${c.label}
          </button>`
        )
        .join('');

      pillsWrap.querySelectorAll<HTMLButtonElement>('.cat-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          sound.play('click');
          this.selectedCategory = (btn.dataset.cat as CategoryId) || 'all';
          this.state.category = this.selectedCategory;
          renderTitleCategoryPills();
        });
      });
    };

    this.uiRoot.querySelector<HTMLButtonElement>('#title-cat-all')?.addEventListener('click', () => {
      sound.play('click');
      this.selectedCategory = 'all';
      this.state.category = 'all';
      renderTitleCategoryPills();
    });

    this.uiRoot.querySelectorAll<HTMLButtonElement>('.cat-group-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const gId = tab.dataset.group as CategoryGroupId;
        if (!gId || gId === this.activeGroupTab) return;
        sound.play('click');
        this.activeGroupTab = gId;
        renderTitleCategoryPills();
      });
    });

    renderTitleCategoryPills();

    this.uiRoot.querySelectorAll<HTMLButtonElement>('.mode-card').forEach((card) => {
      card.addEventListener('click', () => {
        const mode = card.dataset.mode as GameMode;
        if (!mode || mode === 'title') return;
        void sound.initAndUnlock();
        sound.play('click');
        this.startMode(mode);
      });
    });
  }

  public startMode(mode: Exclude<GameMode, 'title'>): void {
    this.teardownMode();
    this.state.mode = mode;
    this.state.screen = 'playing';

    const modeCtx: ModeContext = {
      root: this.uiRoot,
      category: this.selectedCategory,
      fx: this.fx,
      onBackToTitle: () => this.showTitle(),
      onToggleMute: () => this.handleToggleMute(),
      onStateUpdate: (patch) => {
        Object.assign(this.state, patch);
      },
      getMuteIcon: () => this.getMuteIcon(),
    };

    if (mode === 'memory') {
      this.activeController = mountMemoryMode(modeCtx);
    } else if (mode === 'bingo') {
      this.activeController = mountBingoMode(modeCtx);
    } else if (mode === 'puzzle') {
      this.activeController = mountPuzzleMode(modeCtx);
    } else if (mode === 'collection') {
      this.activeController = mountCollectionMode(modeCtx);
    } else if (mode === 'timetable') {
      this.activeController = mountTimetableMode(modeCtx);
    }
  }
}

const app = new SchoolGameApp();
void app.boot();
