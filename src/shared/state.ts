// 共享状态：类型定义、图片/等级数据、持久化与纯状态操作（不涉及 DOM）。

export type Tier = {
  id: string;
  label: string;
  color: string;
  images: string[];
};

export type DropTarget =
  | { kind: "tier"; tierId: string; beforeId: string | null }
  | { kind: "pool"; beforeId: string | null };

export interface ImageItem {
  id: string;
  src: string;
  name: string;
}

export interface AppState {
  tiers: Tier[];
  pool: string[];
}

export const IMAGES: ImageItem[] = Array.from({ length: 14 }, (_, i) => ({
  id: `img-${i + 1}`,
  src: `/images/${String(i + 1).padStart(2, "0")}.png`,
  name: `图片 ${i + 1}`,
}));

export const IMAGE_MAP = new Map(IMAGES.map((img) => [img.id, img]));

export const DEFAULT_TIERS: Omit<Tier, "images">[] = [
  { id: "s", label: "S", color: "#ff7f7f" },
  { id: "a", label: "A", color: "#ffbf7f" },
  { id: "b", label: "B", color: "#ffe27f" },
  { id: "c", label: "C", color: "#b4f07f" },
  { id: "d", label: "D", color: "#7fd4ff" },
  { id: "f", label: "F", color: "#cbd5e1" },
];

export const TIER_COLORS = [
  "#ff7f7f",
  "#ffbf7f",
  "#ffe27f",
  "#b4f07f",
  "#7fd4ff",
  "#c4b5fd",
  "#f0abfc",
  "#94a3b8",
];

const STORAGE_KEY = "tier-maker:v1";

export function initialState(): AppState {
  return {
    tiers: DEFAULT_TIERS.map((t, i) => ({ ...t, id: `${t.id}-${i}`, images: [] })),
    pool: IMAGES.map((img) => img.id),
  };
}

export function loadState(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.tiers) || !Array.isArray(parsed.pool)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略存储失败（例如隐私模式）
  }
}

let idCounter = 0;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function imageById(id: string): ImageItem | undefined {
  return IMAGE_MAP.get(id);
}

export function textColorFor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#1f2937";
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? "#1f2937" : "#ffffff";
}

// ---- 纯状态操作 ----

export function findSource(
  state: AppState,
  id: string,
): { kind: "tier"; tier: Tier } | { kind: "pool" } | null {
  for (const tier of state.tiers) {
    if (tier.images.includes(id)) return { kind: "tier", tier };
  }
  if (state.pool.includes(id)) return { kind: "pool" };
  return null;
}

export function removeFromSource(state: AppState, id: string): void {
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

export function moveTo(state: AppState, id: string, target: DropTarget): void {
  const source = findSource(state, id);
  const origTier = source?.kind === "tier" ? source.tier : null;
  const origIndex = origTier ? origTier.images.indexOf(id) : -1;

  removeFromSource(state, id);

  if (target.kind === "pool") {
    if (target.beforeId && target.beforeId !== id) {
      const idx = state.pool.indexOf(target.beforeId);
      state.pool.splice(idx >= 0 ? idx : state.pool.length, 0, id);
    } else {
      state.pool.push(id);
    }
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

export function nextLabel(state: AppState): string {
  const used = new Set(state.tiers.map((t) => t.label.toUpperCase()));
  for (const ch of "SABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    if (!used.has(ch)) return ch;
  }
  return `${state.tiers.length + 1}`;
}

export function formatResult(state: AppState): string {
  const lines = state.tiers.map((t) => {
    const names = t.images.map((id) => imageById(id)?.name ?? id).join("、");
    return `${t.label}: ${names || "（空）"}`;
  });
  const poolNames = state.pool.map((id) => imageById(id)?.name ?? id).join("、");
  lines.push(`未分类: ${poolNames || "（空）"}`);
  return lines.join("\n");
}
