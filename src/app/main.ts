// 应用入口：持有全局状态、串联左右两个面板。

import {
  formatResult,
  initialState,
  loadState,
  moveTo,
  nextId,
  nextLabel,
  saveState,
  TIER_COLORS,
  type AppState,
  type DropTarget,
} from "../shared/state";
import { loadSongs } from "../shared/data/store";
import { TiersPanel } from "../tiers/index";
import { PoolPanel } from "../pool/index";

let state!: AppState;

// ---- 卡片落点提交（等级内排序 / 跨等级 / 回未分类 共用） ----

function onCardDrop(cardId: string, target: DropTarget): void {
  moveTo(state, cardId, target);
  saveState(state);
  render();
}

// ---- 视图 ----

const tiersPanel = new TiersPanel({
  onRemoveTier: removeTier,
  onTierLabelChange: (tierId, label) => {
    const tier = state.tiers.find((t) => t.id === tierId);
    if (tier) {
      tier.label = label;
      saveState(state);
    }
  },
  onTierColorChange: (tierId, color) => {
    const tier = state.tiers.find((t) => t.id === tierId);
    if (tier) {
      tier.color = color;
      saveState(state);
      render();
    }
  },
  onTierReorder: (fromId, insertBeforeId) => {
    const from = state.tiers.findIndex((t) => t.id === fromId);
    if (from < 0 || insertBeforeId === fromId) return;
    const [tier] = state.tiers.splice(from, 1);
    let insertAt = state.tiers.length;
    if (insertBeforeId) {
      const idx = state.tiers.findIndex((t) => t.id === insertBeforeId);
      if (idx >= 0) insertAt = idx;
    }
    if (insertAt === from) {
      state.tiers.splice(insertAt, 0, tier);
      return;
    }
    state.tiers.splice(insertAt, 0, tier);
    saveState(state);
    render();
  },
  onCardDrop,
});

const poolPanel = new PoolPanel({
  onCardDrop,
});

function render(): void {
  tiersPanel.render(state.tiers);
  poolPanel.render(state.pool);
}

// ---- 工具栏 ----

const addTierBtn = document.getElementById("add-tier")!;
const resetBtn = document.getElementById("reset")!;
const exportBtn = document.getElementById("export")!;
const exportOverlay = document.getElementById("export-overlay")!;
const exportOutput = document.getElementById("export-output")!;
const copyBtn = document.getElementById("copy-export")!;
const closeBtn = document.getElementById("close-export")!;

addTierBtn.addEventListener("click", () => {
  state.tiers.push({
    id: nextId("tier"),
    label: nextLabel(state),
    color: TIER_COLORS[state.tiers.length % TIER_COLORS.length],
    images: [],
  });
  saveState(state);
  render();
});

resetBtn.addEventListener("click", () => {
  state = initialState();
  saveState(state);
  render();
});

exportBtn.addEventListener("click", () => {
  exportOutput.textContent = formatResult(state);
  exportOverlay.hidden = false;
});

closeBtn.addEventListener("click", () => {
  exportOverlay.hidden = true;
});

exportOverlay.addEventListener("click", (e) => {
  if (e.target === exportOverlay) exportOverlay.hidden = true;
});

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(exportOutput.textContent ?? "");
    copyBtn.textContent = "已复制";
  } catch {
    copyBtn.textContent = "复制失败";
  }
  setTimeout(() => (copyBtn.textContent = "复制"), 1200);
});

function removeTier(tierId: string): void {
  const tier = state.tiers.find((t) => t.id === tierId);
  if (!tier) return;
  state.pool.push(...tier.images);
  state.tiers = state.tiers.filter((t) => t.id !== tierId);
  saveState(state);
  render();
}

async function init(): Promise<void> {
  await loadSongs();
  state = loadState() ?? initialState();
  render();
}

void init();
