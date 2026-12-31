import {
  CATEGORIES,
  CATEGORY_GROUPS,
  CATEGORY_GROUP_MAP,
  CATEGORY_MAP,
  getItemsByCategory,
  SCHOOL_ITEMS,
} from '../data/items';
import { sound } from '../systems/audio';
import { store } from '../systems/storage';
import { CategoryGroupId, CategoryId, CategoryMeta, SchoolItem } from '../types';
import { ModeContext, ModeController } from './memory';

type DisplayArea = 'chalkboard' | 'lockers';
type GroupFilter = 'all' | CategoryGroupId;

interface StampQueueEntry {
  slot: HTMLButtonElement;
  item: SchoolItem;
  isNew: boolean;
  delay: number;
}

export function mountCollectionMode(ctx: ModeContext): ModeController {
  let activeCategory: CategoryId = ctx.category;
  let activeGroup: GroupFilter =
    ctx.category === 'all' ? 'all' : (CATEGORY_MAP[ctx.category]?.group ?? 'all');
  let displayArea: DisplayArea = 'chalkboard';
  let boardEl: HTMLElement | null = null;
  let modalEl: HTMLElement | null = null;
  let muteBtn: HTMLButtonElement | null = null;

  // Capture newly unlocked items from this session so they get an extra-special stamp celebration
  const newlyUnlockedIds = new Set<string>(store.consumeRecentlyUnlocked());

  // Tick-driven stamp parade queue so animations & SFX stay deterministic and clean up on destroy
  let stampQueue: StampQueueEntry[] = [];
  let paradeElapsed = 0;
  let paradeTotal = 0;
  let paradePlaced = 0;
  let paradeCelebrated = false;

  function getVisibleCategories(): CategoryMeta[] {
    if (activeCategory !== 'all') {
      return CATEGORIES.filter((c) => c.id === activeCategory);
    }
    if (activeGroup !== 'all') {
      return CATEGORIES.filter((c) => c.group === activeGroup);
    }
    return CATEGORIES.filter((c) => c.id !== 'all');
  }

  function updateHeaderProgress(): void {
    const unlockedCount = store.getUnlockedCount();
    const total = SCHOOL_ITEMS.length;
    const pct = Math.round((unlockedCount / total) * 100);
    const pill = ctx.root.querySelector<HTMLElement>('#col-count-pill');
    if (pill) {
      pill.innerHTML = `集めた数 <strong>${unlockedCount} / ${total}</strong> (${pct}%)`;
    }
    const fill = ctx.root.querySelector<HTMLElement>('#col-progress-fill');
    if (fill) {
      fill.style.width = `${pct}%`;
    }
    ctx.onStateUpdate({
      screen: 'playing',
      mode: 'collection',
      unlockedCount,
    });
  }

  function renderSubCategoryBar(): void {
    const subWrap = ctx.root.querySelector<HTMLElement>('#col-subcats');
    const allGroupBtn = ctx.root.querySelector<HTMLButtonElement>('#col-group-all');
    if (!subWrap) return;

    allGroupBtn?.classList.toggle('active', activeGroup === 'all');
    ctx.root.querySelectorAll<HTMLButtonElement>('#col-groups .cat-group-tab').forEach((btn) => {
      const gId = btn.dataset.group as CategoryGroupId;
      const isActive = gId === activeGroup;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    if (activeGroup === 'all') {
      subWrap.innerHTML = '';
      subWrap.style.display = 'none';
      return;
    }

    const groupMeta = CATEGORY_GROUP_MAP[activeGroup];
    const groupCats = CATEGORIES.filter((c) => c.group === activeGroup);
    subWrap.style.display = 'flex';
    subWrap.innerHTML = `
      <button type="button" class="cat-pill ${activeCategory === 'all' ? 'active' : ''}" data-cat="all" style="--cat-color:${groupMeta.color};">
        ${groupMeta.icon} ${groupMeta.label}すべて
      </button>
      ${groupCats
        .map(
          (c) => `
        <button type="button" class="cat-pill ${c.id === activeCategory ? 'active' : ''}" data-cat="${c.id}" style="--cat-color:${c.color};">
          ${c.icon} ${c.shortLabel}
        </button>`
        )
        .join('')}
    `;

    subWrap.querySelectorAll<HTMLButtonElement>('.cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.play('click');
        activeCategory = (btn.dataset.cat as CategoryId) || 'all';
        subWrap.querySelectorAll('.cat-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderItems(true);
      });
    });
  }

  function buildShell(): void {
    const unlockedCount = store.getUnlockedCount();
    const total = SCHOOL_ITEMS.length;
    const pct = Math.round((unlockedCount / total) * 100);
    const unlockAllActive = store.isUnlockAll();
    const allCat = CATEGORY_MAP.all;

    ctx.root.innerHTML = `
      <header class="hud-bar">
        <div class="hud-group">
          <button class="btn btn-sm" id="col-back">◀ もどる</button>
          <span class="mode-title-badge">🏫 教室コレクション</span>
        </div>
        <div class="hud-group">
          <span class="hud-pill" id="col-count-pill">集めた数 <strong>${unlockedCount} / ${total}</strong> (${pct}%)</span>
          <div class="progress-track" aria-label="コレクション達成率">
            <div class="progress-fill" id="col-progress-fill" style="width:${pct}%"></div>
          </div>
          <button class="btn btn-sm" id="col-mute" aria-label="おと切り替え">${ctx.getMuteIcon()}</button>
        </div>
      </header>
      <div class="collection-wrap">
        <div class="collection-controls">
          <div class="col-controls-top">
            <div class="col-groups-bar" id="col-groups" role="tablist" aria-label="コレクションのグループ">
              <button type="button" class="cat-pill cat-pill-all ${activeGroup === 'all' ? 'active' : ''}" id="col-group-all" style="--cat-color:${allCat.color};">
                ${allCat.icon} ぜんぶ
              </button>
              <span class="cat-group-sep" aria-hidden="true"></span>
              ${CATEGORY_GROUPS.map(
                (g) => `
                <button type="button" role="tab" aria-selected="${g.id === activeGroup}" class="cat-group-tab ${g.id === activeGroup ? 'active' : ''}" data-group="${g.id}" style="--grp-color:${g.color};--grp-bg:${g.bgTint};">
                  ${g.icon} ${g.label}
                </button>`
              ).join('')}
            </div>
            <div class="hud-group" id="col-views">
              <button class="seg-btn ${displayArea === 'chalkboard' ? 'active' : ''}" data-view="chalkboard">🖍️ 黒板ギャラリー</button>
              <button class="seg-btn ${displayArea === 'lockers' ? 'active' : ''}" data-view="lockers">🗄️ 教室ロッカー</button>
              <button class="btn btn-sm ${unlockAllActive ? 'btn-leaf' : ''}" id="col-unlock-all" title="全イラストのロック解除を切り替え">
                ${unlockAllActive ? '🔓 すべて解放中' : '🔒 すべて解放'}
              </button>
              <button class="btn btn-sm btn-primary" id="col-parade" title="集めたグッズをスタンプ演出で飾りなおす">✨ ポンポン飾る！</button>
            </div>
          </div>
          <div class="col-subcats-row" id="col-subcats" style="display:none;"></div>
        </div>
        <div class="collection-board view-${displayArea}" id="col-board"></div>
      </div>
    `;

    boardEl = ctx.root.querySelector('#col-board');
    muteBtn = ctx.root.querySelector('#col-mute');

    ctx.root.querySelector('#col-back')?.addEventListener('click', () => {
      sound.play('click');
      ctx.onBackToTitle();
    });
    muteBtn?.addEventListener('click', () => {
      ctx.onToggleMute();
      if (muteBtn) muteBtn.textContent = ctx.getMuteIcon();
    });

    ctx.root.querySelector<HTMLButtonElement>('#col-group-all')?.addEventListener('click', () => {
      sound.play('click');
      activeGroup = 'all';
      activeCategory = 'all';
      renderSubCategoryBar();
      renderItems(true);
    });

    ctx.root.querySelectorAll<HTMLButtonElement>('#col-groups .cat-group-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gId = btn.dataset.group as CategoryGroupId;
        if (!gId) return;
        sound.play('click');
        activeGroup = gId;
        activeCategory = 'all';
        renderSubCategoryBar();
        renderItems(true);
      });
    });

    ctx.root.querySelectorAll<HTMLButtonElement>('#col-views .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextView = (btn.dataset.view as DisplayArea) || 'chalkboard';
        if (nextView === displayArea) return;
        sound.play('snap', 1.05);
        displayArea = nextView;
        ctx.root.querySelectorAll('#col-views .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (boardEl) {
          boardEl.className = `collection-board view-${displayArea}`;
        }
        renderItems(true);
      });
    });

    const unlockAllBtn = ctx.root.querySelector<HTMLButtonElement>('#col-unlock-all');
    unlockAllBtn?.addEventListener('click', () => {
      const enabled = store.toggleUnlockAll();
      sound.play(enabled ? 'unlock' : 'click', enabled ? 1.04 : 0.96);
      unlockAllBtn.classList.toggle('btn-leaf', enabled);
      unlockAllBtn.textContent = enabled ? '🔓 すべて解放中' : '🔒 すべて解放';
      updateHeaderProgress();
      renderItems(true);
    });

    ctx.root.querySelector('#col-parade')?.addEventListener('click', () => {
      const visibleCats = getVisibleCategories();
      const unlockedInView = visibleCats.flatMap((c) =>
        getItemsByCategory(c.id).filter((it) => store.isUnlocked(it.id))
      );
      if (unlockedInView.length === 0) {
        sound.play('warn');
        return;
      }
      sound.play('click', 1.12);
      renderItems(true);
    });

    updateHeaderProgress();
    renderSubCategoryBar();
    renderItems(true);
  }

  function triggerStampBurstOnSlot(slot: HTMLButtonElement, isNew: boolean, withFx: boolean): void {
    slot.classList.remove('col-slot-pending', 'col-stamp-in', 'col-stamp-new', 'col-slot-tap');
    // Force reflow so re-triggering the CSS animation always plays cleanly
    void slot.offsetWidth;
    slot.classList.add(isNew ? 'col-stamp-new' : 'col-stamp-in');

    // Brief stamp mark + onomatopoeia pop ("ペタッ！" on chalkboard, "ポンッ！" on lockers)
    const oldBurst = slot.querySelector('.col-stamp-fx');
    oldBurst?.remove();
    const fxBadge = document.createElement('div');
    fxBadge.className = 'col-stamp-fx' + (isNew ? ' is-new' : '');
    const word = isNew ? 'NEW!' : displayArea === 'chalkboard' ? 'ペタッ！' : 'ポンッ！';
    fxBadge.innerHTML = `
      <img src="assets/sprites/hanamaru.webp" alt="" draggable="false" />
      <span>${word}</span>
    `;
    slot.appendChild(fxBadge);
    fxBadge.addEventListener('animationend', () => fxBadge.remove(), { once: true });

    if (withFx && boardEl) {
      const rect = slot.getBoundingClientRect();
      const boardRect = boardEl.getBoundingClientRect();
      const visible =
        rect.width > 0 &&
        rect.bottom >= boardRect.top &&
        rect.top <= boardRect.bottom;
      if (visible) {
        ctx.fx.burstSparkles(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
          isNew ? 16 : 9
        );
      }
    }
  }

  function renderItems(animatePlacement: boolean): void {
    if (!boardEl) return;
    boardEl.innerHTML = '';
    stampQueue = [];
    paradeElapsed = 0;
    paradePlaced = 0;
    paradeCelebrated = false;

    const visibleCategories = getVisibleCategories();
    const showGroupHeaders = activeCategory === 'all';

    let unlockedOrder = 0;
    const maxAnimatedSlots = 24;
    let lastRenderedGroup: CategoryGroupId | null = null;

    visibleCategories.forEach((cat) => {
      const catItems = getItemsByCategory(cat.id);
      if (catItems.length === 0) return;

      if (showGroupHeaders && cat.group && cat.group !== lastRenderedGroup) {
        lastRenderedGroup = cat.group;
        const gMeta = CATEGORY_GROUP_MAP[cat.group];
        const gItems = gMeta.categories.flatMap((cid) => getItemsByCategory(cid));
        const gUnlocked = gItems.filter((it) => store.isUnlocked(it.id)).length;

        const groupHeader = document.createElement('div');
        groupHeader.className = 'col-group-header';
        groupHeader.style.setProperty('--grp-color', gMeta.color);
        groupHeader.innerHTML = `
          <span class="col-group-banner">
            <span class="col-group-icon">${gMeta.icon}</span>
            <span class="col-group-name">${gMeta.label}</span>
          </span>
          <span class="col-group-line" aria-hidden="true"></span>
          <span class="col-group-count">${gUnlocked} / ${gItems.length}</span>
        `;
        boardEl!.appendChild(groupHeader);
      }

      const unlockedInCat = catItems.filter((it) => store.isUnlocked(it.id)).length;

      const section = document.createElement('section');
      section.className = 'col-shelf-section';
      section.style.setProperty('--shelf-color', cat.color);

      const header = document.createElement('div');
      header.className = 'col-shelf-header';
      header.innerHTML = `
        <span class="col-shelf-title">
          <span class="col-shelf-badge" style="background:${cat.color};">${cat.icon} ${cat.label}</span>
        </span>
        <span class="col-shelf-progress">${unlockedInCat} / ${catItems.length}</span>
      `;
      section.appendChild(header);

      const grid = document.createElement('div');
      grid.className = 'col-shelf-grid';

      catItems.forEach((item) => {
        const count = store.getItemCount(item.id);
        const unlocked = store.isUnlocked(item.id);
        const isNew = unlocked && newlyUnlockedIds.has(item.id);
        const shouldAnimateSlot = unlocked && animatePlacement && unlockedOrder < maxAnimatedSlots;

        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'col-slot' + (unlocked ? '' : ' locked');
        slot.style.setProperty('--slot-cat-color', cat.color);
        if (shouldAnimateSlot) {
          slot.classList.add('col-slot-pending');
        }

        slot.innerHTML = `
          ${isNew ? '<span class="col-slot-new-tag">NEW!</span>' : ''}
          ${count > 0 ? `<span class="col-slot-count">×${count}</span>` : ''}
          <img src="${item.image}" alt="${unlocked ? item.name : 'みはっけん'}" draggable="false" />
          <div class="col-slot-name">${unlocked ? item.name : '？？？'}</div>
          <span class="col-slot-cat" style="background:${unlocked ? cat.color : 'rgba(0,0,0,0.2)'};">
            ${cat.shortLabel}
          </span>
        `;

        slot.addEventListener('click', () => {
          if (unlocked) {
            sound.play('stamp', 1.06);
            triggerStampBurstOnSlot(slot, false, true);
            openDetail(item, unlocked, count);
          } else {
            sound.play('click', 0.92);
            openDetail(item, unlocked, count);
          }
        });

        grid.appendChild(slot);

        if (shouldAnimateSlot) {
          // Brisk rhythmic cadence for top visible slots so total parade stays snappy without reflow jank
          const stepSec = unlockedOrder < 12 ? 0.055 : 0.03;
          const delay = 0.04 + unlockedOrder * stepSec;
          stampQueue.push({ slot, item, isNew, delay });
        }
        if (unlocked) {
          unlockedOrder += 1;
        }
      });

      section.appendChild(grid);
      boardEl!.appendChild(section);
    });

    paradeTotal = stampQueue.length;
  }

  function openDetail(item: SchoolItem, unlocked: boolean, count: number): void {
    modalEl?.remove();
    const cat = CATEGORY_MAP[item.category] ?? CATEGORY_MAP.all;
    modalEl = document.createElement('div');
    modalEl.className = 'modal-backdrop';
    modalEl.innerHTML = `
      <div class="modal-card">
        <span class="hud-pill" style="background:${cat.color};color:#fff;border-color:#3a2618;">
          ${cat.icon} ${cat.label}
        </span>
        <img class="modal-art ${unlocked ? 'col-modal-stamp-art' : ''}" id="col-modal-art" src="${item.image}" alt="${unlocked ? item.name : '？？？'}"
             style="${unlocked ? 'cursor:pointer;' : 'filter:brightness(0) opacity(0.25);'}" />
        <h2>${unlocked ? item.name : '？？？'}</h2>
        ${unlocked ? `<div style="font-size:13px;font-weight:800;color:#7a563a;margin-top:-6px;">${item.kana}</div>` : ''}
        <div style="font-size:14px;font-weight:800;color:#4a301d;background:#fff;border:2.5px solid #3a2618;border-radius:14px;padding:10px 14px;line-height:1.5;width:100%;">
          ${unlocked ? item.trivia : '神経衰弱・ビンゴ・絵合わせタイムアタックで遊ぶと、教室に飾られるよ！'}
        </div>
        ${
          unlocked
            ? count > 0
              ? `<div style="font-size:13px;font-weight:900;color:#c84b18;">みつけた回数：${count}回</div>`
              : `<div style="font-size:13px;font-weight:900;color:#2ba852;">🔓 すべて解放中（イラスト閲覧モード）</div>`
            : ''
        }
        <div class="modal-actions">
          <button class="btn btn-primary" id="col-close">とじる</button>
        </div>
      </div>
    `;

    if (unlocked) {
      const artEl = modalEl.querySelector<HTMLImageElement>('#col-modal-art');
      artEl?.addEventListener('click', () => {
        sound.play('stamp', 1.0 + Math.random() * 0.14);
        artEl.classList.remove('col-modal-stamp-art');
        void artEl.offsetWidth;
        artEl.classList.add('col-modal-stamp-art');
        const r = artEl.getBoundingClientRect();
        ctx.fx.burstSparkles(r.left + r.width / 2, r.top + r.height / 2, 14);
      });
    }

    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) {
        modalEl?.remove();
        modalEl = null;
      }
    });
    modalEl.querySelector('#col-close')?.addEventListener('click', () => {
      sound.play('click');
      modalEl?.remove();
      modalEl = null;
    });
    ctx.root.appendChild(modalEl);
  }

  buildShell();

  return {
    tick(dt: number) {
      if (stampQueue.length === 0) return;
      paradeElapsed += dt;

      let playedAudioThisFrame = false;
      while (stampQueue.length > 0 && stampQueue[0].delay <= paradeElapsed) {
        const entry = stampQueue.shift()!;
        const shouldSparkle = entry.isNew || paradePlaced < 10 || paradePlaced % 3 === 0;
        triggerStampBurstOnSlot(entry.slot, entry.isNew, shouldSparkle);

        if (!playedAudioThisFrame) {
          playedAudioThisFrame = true;
          const pitch = Math.min(1.32, 0.94 + (paradePlaced % 10) * 0.042);
          if (entry.isNew) {
            sound.play('unlock', 1.04);
          } else {
            sound.play(paradePlaced % 2 === 0 ? 'stamp' : 'snap', pitch);
          }
        }
        paradePlaced += 1;
      }

      if (stampQueue.length === 0 && paradeTotal > 0 && !paradeCelebrated) {
        paradeCelebrated = true;
        if (newlyUnlockedIds.size > 0 || paradeTotal >= 4) {
          sound.play('combo', 1.08);
          ctx.fx.burstConfetti(newlyUnlockedIds.size > 0 ? 48 : 26);
        }
      }
    },
    destroy() {
      stampQueue = [];
      modalEl?.remove();
    },
  };
}
