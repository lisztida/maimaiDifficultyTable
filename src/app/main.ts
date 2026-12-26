// 应用入口：持有全局状态、串联左右两个面板。

import {
  initialState,
  loadState,
  moveTo,
  nextId,
  nextLabel,
  saveState,
  TIER_COLORS,
  type AppState,
  type DropTarget,
  type Tier,
} from "../shared/state";
import { allSongs, API_BASE, loadSongs, songById } from "../shared/data/store";
import { TiersPanel } from "../tiers/index";
import { PoolPanel } from "../pool/index";

let state!: AppState;

// ---- 特殊等级：用上传的小图片作为等级名称 ----

const addSpecialBtn = document.getElementById("add-special-tier")!;
const specialImageInput = document.getElementById("special-image-input") as HTMLInputElement;
let pendingSpecialTierId: string | null = null;

addSpecialBtn.addEventListener("click", () => {
  pendingSpecialTierId = null;
  specialImageInput.click();
});

specialImageInput.addEventListener("change", () => {
  const file = specialImageInput.files?.[0];
  specialImageInput.value = "";
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result !== "string") return;
    if (pendingSpecialTierId) {
      const tier = state.tiers.find((t) => t.id === pendingSpecialTierId);
      if (tier) tier.labelImage = reader.result;
    } else {
      state.tiers.push({
        id: nextId("tier"),
        label: "",
        color: "#f0abfc",
        images: [],
        labelImage: reader.result,
      });
    }
    pendingSpecialTierId = null;
    saveState(state);
    render();
  };
  reader.readAsDataURL(file);
});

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
  onSpecialImageClick: (tierId) => {
    pendingSpecialTierId = tierId;
    specialImageInput.click();
  },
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
const importBtn = document.getElementById("import")!;
const importFileInput = document.getElementById("import-file") as HTMLInputElement;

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

const generateTableBtn = document.getElementById("generate-table")!;
const generateOverlay = document.getElementById("generate-overlay")!;
const genTitle = document.getElementById("gen-title") as HTMLInputElement;
const genAddDesc = document.getElementById("gen-add-desc") as HTMLInputElement;
const genMaker = document.getElementById("gen-maker") as HTMLInputElement;
const genConfirm = document.getElementById("gen-confirm")!;
const genCancel = document.getElementById("gen-cancel")!;

generateTableBtn.addEventListener("click", () => {
  generateOverlay.hidden = false;
});

genCancel.addEventListener("click", () => {
  generateOverlay.hidden = true;
});

generateOverlay.addEventListener("click", (e) => {
  if (e.target === generateOverlay) generateOverlay.hidden = true;
});

genConfirm.addEventListener("click", async () => {
  const title = genTitle.value.trim() || "难度表";
  const payload = {
    tiers: state.tiers.map((t) => ({
      label: t.label,
      images: t.images,
      labelImage: t.labelImage ?? null,
    })),
    title,
    addDescription: genAddDesc.checked,
    maker: genMaker.value.trim() || "雷人、牢达",
  };
  genConfirm.textContent = "生成中…";
  genConfirm.disabled = true;
  try {
    const res = await fetch(`${API_BASE}/api/generate-table`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      alert(`生成失败：${err?.detail ?? err?.error ?? `HTTP ${res.status}`}`);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    generateOverlay.hidden = true;
  } catch (err) {
    alert(`生成失败：${String(err)}`);
  } finally {
    genConfirm.textContent = "生成";
    genConfirm.disabled = false;
  }
});

function downloadJson(name: string, text: string): void {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

exportBtn.addEventListener("click", () => {
  // 导出的 JSON 不包含特殊等级
  const tiers = state.tiers
    .filter((t) => !t.labelImage)
    .map((t) => ({
      label: t.label,
      songs: t.images.map((id) => {
        const song = songById(id);
        return { shortId: song?.shortId ?? "", dif: song?.dif ?? "" };
      }),
    }));
  downloadJson("难度表.json", JSON.stringify({ tiers }, null, 2));
});

function importFromJson(text: string): void {
  const data = JSON.parse(text) as {
    tiers?: { label?: string; songs?: { shortId?: string; dif?: string }[] }[];
  };
  if (!Array.isArray(data?.tiers)) throw new Error("格式不正确：缺少 tiers 数组");

  const lookup = new Map<string, string>();
  for (const s of allSongs()) lookup.set(`${s.shortId}/${s.dif}`, s.id);

  const colorByLabel = new Map(state.tiers.map((t) => [t.label, t.color]));

  // 清空现有等级：歌曲全部回到未分类
  for (const t of state.tiers) state.pool.push(...t.images);
  state.tiers = [];

  // 只按 JSON 重建等级
  for (const t of data.tiers) {
    const label = (t?.label ?? "").trim();
    if (!label) continue;
    const tier: Tier = {
      id: nextId("tier"),
      label,
      color: colorByLabel.get(label) ?? TIER_COLORS[state.tiers.length % TIER_COLORS.length],
      images: [],
    };
    state.tiers.push(tier);
    for (const s of t?.songs ?? []) {
      const id = lookup.get(`${s?.shortId}/${s?.dif}`);
      if (!id) continue;
      moveTo(state, id, { kind: "tier", tierId: tier.id, beforeId: null });
    }
  }
}

importBtn.addEventListener("click", () => importFileInput.click());

importFileInput.addEventListener("change", async () => {
  const file = importFileInput.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    importFromJson(text);
    saveState(state);
    render();
  } catch (err) {
    alert(`导入失败：${String(err)}`);
  } finally {
    importFileInput.value = "";
  }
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
