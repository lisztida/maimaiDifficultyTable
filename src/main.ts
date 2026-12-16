// Tier Maker 前端逻辑：把图片拖拽到对应的等级。

type Tier = {
  id: string;
  label: string;
  color: string;
  images: string[];
};

type DropTarget =
  | { kind: "tier"; tierId: string; beforeId: string | null }
  | { kind: "pool" };

interface ImageItem {
  id: string;
  src: string;
  name: string;
}

const IMAGES: ImageItem[] = Array.from({ length: 14 }, (_, i) => ({
  id: `img-${i + 1}`,
  src: `/images/${String(i + 1).padStart(2, "0")}.png`,
  name: `图片 ${i + 1}`,
}));

const IMAGE_MAP = new Map(IMAGES.map((img) => [img.id, img]));

const DEFAULT_TIERS: Omit<Tier, "images">[] = [
  { id: "s", label: "S", color: "#ff7f7f" },
  { id: "a", label: "A", color: "#ffbf7f" },
  { id: "b", label: "B", color: "#ffe27f" },
  { id: "c", label: "C", color: "#b4f07f" },
  { id: "d", label: "D", color: "#7fd4ff" },
  { id: "f", label: "F", color: "#cbd5e1" },
];

const STORAGE_KEY = "tier-maker:v1";

function initialState(): { tiers: Tier[]; pool: string[] } {
  return {
    tiers: DEFAULT_TIERS.map((t, i) => ({ ...t, id: `${t.id}-${i}`, images: [] })),
    pool: IMAGES.map((img) => img.id),
  };
}

let state: { tiers: Tier[]; pool: string[] } = loadState() ?? initialState();

function loadState(): { tiers: Tier[]; pool: string[] } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { tiers: Tier[]; pool: string[] };
    if (!parsed || !Array.isArray(parsed.tiers) || !Array.isArray(parsed.pool)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveState(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略存储失败（例如隐私模式）
  }
}

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

// ---- DOM 引用 ----

const tierListEl = document.getElementById("tier-list")!;
const poolEl = document.getElementById("pool")!;
const addTierBtn = document.getElementById("add-tier")!;
const resetBtn = document.getElementById("reset")!;
const exportBtn = document.getElementById("export")!;
const exportOverlay = document.getElementById("export-overlay")!;
const exportOutput = document.getElementById("export-output")!;
const copyBtn = document.getElementById("copy-export")!;
const closeBtn = document.getElementById("close-export")!;

const TIER_COLORS = [
  "#ff7f7f",
  "#ffbf7f",
  "#ffe27f",
  "#b4f07f",
  "#7fd4ff",
  "#c4b5fd",
  "#f0abfc",
  "#94a3b8",
];

// ---- 渲染 ----

function render(): void {
  tierListEl.innerHTML = "";
  for (const tier of state.tiers) tierListEl.appendChild(renderTier(tier));

  poolEl.innerHTML = "";
  for (const id of state.pool) poolEl.appendChild(renderCard(id));
}

function renderTier(tier: Tier): HTMLElement {
  const row = document.createElement("section");
  row.className = "tier-row";
  row.dataset.tierId = tier.id;

  const label = document.createElement("div");
  label.className = "tier-label";
  label.style.backgroundColor = tier.color;
  label.style.color = textColorFor(tier.color);

  const text = document.createElement("span");
  text.className = "tier-text";
  text.contentEditable = "true";
  text.spellcheck = false;
  text.textContent = tier.label;
  text.title = "点击编辑等级名称";
  text.addEventListener("blur", () => {
    const next = text.textContent?.trim();
    if (next) tier.label = next;
    else text.textContent = tier.label;
    saveState();
  });
  text.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      text.blur();
    }
  });

  const color = document.createElement("input");
  color.type = "color";
  color.className = "tier-color";
  color.value = tier.color;
  color.title = "修改等级颜色";
  color.addEventListener("change", () => {
    tier.color = color.value;
    saveState();
    render();
  });

  label.append(text, color);

  const items = document.createElement("div");
  items.className = "tier-items";
  for (const id of tier.images) items.appendChild(renderCard(id));

  const remove = document.createElement("button");
  remove.className = "tier-remove";
  remove.textContent = "×";
  remove.title = "删除该等级（其中的图片会回到未分类）";
  remove.addEventListener("click", () => removeTier(tier.id));

  row.append(label, items, remove);
  row.addEventListener("dragover", (e) => onTierDragOver(e, tier.id, row));
  row.addEventListener("drop", (e) => onDrop(e));

  return row;
}

function renderCard(id: string): HTMLElement {
  const item = IMAGE_MAP.get(id);
  const card = document.createElement("div");
  card.className = "card";
  card.draggable = true;
  card.dataset.imageId = id;
  card.title = item?.name ?? id;

  const img = document.createElement("img");
  img.src = item?.src ?? "";
  img.alt = item?.name ?? id;
  img.draggable = false;
  card.appendChild(img);

  card.addEventListener("dragstart", (e) => onDragStart(e, id, card));
  card.addEventListener("dragend", onDragEnd);

  return card;
}

// ---- 拖拽逻辑 ----

let draggingId: string | null = null;
let dropTarget: DropTarget | null = null;

function onDragStart(e: DragEvent, id: string, card: HTMLElement): void {
  draggingId = id;
  dropTarget = null;
  e.dataTransfer?.setData("text/plain", id);
  if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  requestAnimationFrame(() => card.classList.add("dragging"));
}

function onDragEnd(): void {
  draggingId = null;
  dropTarget = null;
  clearHighlights();
  document.querySelectorAll(".dragging").forEach((el) => el.classList.remove("dragging"));
}

function onTierDragOver(e: DragEvent, tierId: string, row: HTMLElement): void {
  if (!draggingId) return;
  e.preventDefault();
  const target = e.target as HTMLElement | null;
  const card = target?.closest?.(".card") as HTMLElement | null;
  const beforeId = card ? (card.dataset.imageId ?? null) : null;
  dropTarget = { kind: "tier", tierId, beforeId };
  highlight(row);
}

function onPoolDragOver(e: DragEvent): void {
  if (!draggingId) return;
  e.preventDefault();
  dropTarget = { kind: "pool" };
  highlight(poolEl);
}

function onDrop(e: DragEvent): void {
  e.preventDefault();
  if (!draggingId || !dropTarget) return;
  moveTo(draggingId, dropTarget);
  saveState();
  render();
  clearHighlights();
}

function highlight(el: HTMLElement): void {
  document.querySelectorAll(".dragover").forEach((x) => x.classList.remove("dragover"));
  el.classList.add("dragover");
}

function clearHighlights(): void {
  document.querySelectorAll(".dragover").forEach((x) => x.classList.remove("dragover"));
}

function moveTo(id: string, target: DropTarget): void {
  const source = findSource(id);
  const origTier = source?.kind === "tier" ? source.tier : null;
  const origIndex = origTier ? origTier.images.indexOf(id) : -1;

  removeFromSource(id);

  if (target.kind === "pool") {
    state.pool.push(id);
    return;
  }

  const tier = state.tiers.find((t) => t.id === target.tierId);
  if (!tier) {
    state.pool.push(id);
    return;
  }

  let index = tier.images.length;
  if (target.beforeId && target.beforeId !== id && tier.images.includes(target.beforeId)) {
    index = tier.images.indexOf(target.beforeId);
  } else if (target.beforeId === id && origIndex >= 0) {
    index = origIndex;
  }
  tier.images.splice(index, 0, id);
}

function findSource(id: string): { kind: "tier"; tier: Tier } | { kind: "pool" } | null {
  for (const tier of state.tiers) {
    if (tier.images.includes(id)) return { kind: "tier", tier };
  }
  if (state.pool.includes(id)) return { kind: "pool" };
  return null;
}

function removeFromSource(id: string): void {
  for (const tier of state.tiers) {
    const i = tier.images.indexOf(id);
    if (i >= 0) {
      tier.images.splice(i, 1);
      return;
    }
  }
  const p = state.pool.indexOf(id);
  if (p >= 0) state.pool.splice(p, 1);
}

// ---- 工具栏操作 ----

addTierBtn.addEventListener("click", () => {
  state.tiers.push({
    id: nextId("tier"),
    label: nextLabel(),
    color: TIER_COLORS[state.tiers.length % TIER_COLORS.length],
    images: [],
  });
  saveState();
  render();
});

resetBtn.addEventListener("click", () => {
  state = initialState();
  saveState();
  render();
});

exportBtn.addEventListener("click", () => {
  exportOutput.textContent = formatResult();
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

poolEl.addEventListener("dragover", onPoolDragOver);
poolEl.addEventListener("drop", onDrop);

function removeTier(tierId: string): void {
  const tier = state.tiers.find((t) => t.id === tierId);
  if (!tier) return;
  state.pool.push(...tier.images);
  state.tiers = state.tiers.filter((t) => t.id !== tierId);
  saveState();
  render();
}

function nextLabel(): string {
  const used = new Set(state.tiers.map((t) => t.label.toUpperCase()));
  for (const ch of "SABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    if (!used.has(ch)) return ch;
  }
  return `${state.tiers.length + 1}`;
}

function formatResult(): string {
  const lines = state.tiers.map((t) => {
    const names = t.images.map((id) => IMAGE_MAP.get(id)?.name ?? id).join("、");
    return `${t.label}: ${names || "（空）"}`;
  });
  const poolNames = state.pool.map((id) => IMAGE_MAP.get(id)?.name ?? id).join("、");
  lines.push(`未分类: ${poolNames || "（空）"}`);
  return lines.join("\n");
}

function textColorFor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#1f2937";
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? "#1f2937" : "#ffffff";
}

render();
