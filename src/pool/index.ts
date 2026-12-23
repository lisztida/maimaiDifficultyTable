// 右侧「未分类图片」面板：分页渲染、池内排序（Pointer Events）、筛选与拖入等级。
// 支持「标准卡片 / 详细卡片」两种模式；拖动时统一使用标准卡片形态。

import { createPointerCard, type PointerCardHandlers } from "../shared/cards";
import { SongCard, type CardMode } from "../shared/card";
import { allSongs, songById } from "../shared/data/store";
import type { DropTarget } from "../shared/state";

export interface PoolPanelHandlers {
  onCardDrop(cardId: string, target: DropTarget): void;
}

interface CardSnapshot {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

type DifficultyFilter = "all" | "14" | "14plus";

// 版本按发布顺序排序展示（00 maimai ... 27 MAGiCAL），界面上不显示编号。
const VERSION_ORDER = [
  "maimai", "maimai PLUS", "GreeN", "GreeN PLUS", "ORANGE", "ORANGE PLUS",
  "PiNK", "PiNK PLUS", "MURASAKi", "MURASAKi PLUS", "MiLK", "MiLK PLUS",
  "FiNALE", "DX", "DX PLUS", "Splash", "Splash PLUS", "UNiVERSE", "UNiVERSE PLUS",
  "FESTiVAL", "FESTiVAL PLUS", "BUDDiES", "BUDDiES PLUS", "PRiSM", "PRiSM PLUS",
  "CiRCLE", "CiRCLE PLUS", "MAGiCAL",
];

function versionIndex(v: string): number {
  const i = VERSION_ORDER.indexOf(v);
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
}

export class PoolPanel implements PointerCardHandlers {
  private readonly el: HTMLElement;
  private readonly modeBtn: HTMLElement;
  private readonly difficultyFilterEl: HTMLSelectElement;
  private readonly versionFilterEl: HTMLSelectElement;
  private readonly pagerPrev: HTMLButtonElement;
  private readonly pagerNext: HTMLButtonElement;
  private readonly pagerInfo: HTMLElement;

  private poolOrder: string[] = [];
  private filteredOrder: string[] = [];
  private pageOrder: string[] = [];
  private currentPage = 1;
  private pageSize = 12;
  private cards = new Map<string, SongCard>();
  private mode: CardMode = "standard";
  private difficultyFilter: DifficultyFilter = "all";
  private versionFilter = "all";
  private versionOptionsReady = false;

  private draggingId: string | null = null;
  private activePointerId: number | null = null;
  private dragMeta: CardSnapshot[] = [];
  private grabOffset = { x: 0, y: 0 };
  private hoverTierRow: HTMLElement | null = null;

  constructor(private readonly handlers: PoolPanelHandlers) {
    this.el = document.getElementById("pool")!;
    this.modeBtn = document.getElementById("pool-mode-toggle")!;
    this.difficultyFilterEl = document.getElementById("pool-difficulty-filter") as HTMLSelectElement;
    this.versionFilterEl = document.getElementById("pool-version-filter") as HTMLSelectElement;
    this.pagerPrev = document.getElementById("pager-prev") as HTMLButtonElement;
    this.pagerNext = document.getElementById("pager-next") as HTMLButtonElement;
    this.pagerInfo = document.getElementById("pager-info")!;

    this.modeBtn.addEventListener("click", () => this.toggleMode());
    this.difficultyFilterEl.addEventListener("change", () => this.onFilterChange());
    this.versionFilterEl.addEventListener("change", () => this.onFilterChange());
    this.pagerPrev.addEventListener("click", () => this.goToPage(this.currentPage - 1));
    this.pagerNext.addEventListener("click", () => this.goToPage(this.currentPage + 1));
  }

  render(pool: string[]): void {
    this.poolOrder = pool;
    this.populateVersionOptions();
    this.filteredOrder = pool.filter((id) => this.matchesFilter(id));
    this.pageSize = this.computePageSize();
    this.clampPage();

    const start = (this.currentPage - 1) * this.pageSize;
    this.pageOrder = this.filteredOrder.slice(start, start + this.pageSize);

    this.cards.clear();
    this.el.innerHTML = "";
    this.el.classList.toggle("detailed", this.mode === "detailed");
    for (const id of this.pageOrder) {
      const song = songById(id);
      if (!song) continue;
      const card = createPointerCard(song, this.mode, this);
      this.cards.set(id, card);
      this.el.appendChild(card.element);
    }
    this.updateModeBtn();
    this.updatePager();
  }

  private onFilterChange(): void {
    this.difficultyFilter = this.difficultyFilterEl.value as DifficultyFilter;
    this.versionFilter = this.versionFilterEl.value;
    this.currentPage = 1;
    this.render(this.poolOrder);
  }

  private matchesFilter(id: string): boolean {
    const song = songById(id);
    if (!song) return false;

    if (this.difficultyFilter !== "all") {
      const lv = Number.parseFloat(song.lv);
      if (Number.isNaN(lv)) return false;
      if (this.difficultyFilter === "14" && lv > 14.5) return false;
      if (this.difficultyFilter === "14plus" && lv < 14.6) return false;
    }

    if (this.versionFilter !== "all" && song.version !== this.versionFilter) return false;

    return true;
  }

  private populateVersionOptions(): void {
    if (this.versionOptionsReady) return;
    const versions = new Set<string>();
    for (const s of allSongs()) versions.add(s.version);
    this.versionFilterEl.innerHTML = '<option value="all">全部版本</option>';
    for (const v of [...versions].sort((a, b) => versionIndex(a) - versionIndex(b))) {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      this.versionFilterEl.appendChild(opt);
    }
    this.versionOptionsReady = true;
  }

  private toggleMode(): void {
    this.mode = this.mode === "standard" ? "detailed" : "standard";
    this.currentPage = 1;
    this.render(this.poolOrder);
  }

  private goToPage(page: number): void {
    this.currentPage = page;
    this.render(this.poolOrder);
  }

  private clampPage(): void {
    const totalPages = Math.max(1, Math.ceil(this.filteredOrder.length / this.pageSize));
    if (this.currentPage < 1) this.currentPage = 1;
    if (this.currentPage > totalPages) this.currentPage = totalPages;
  }

  private updatePager(): void {
    const totalPages = Math.max(1, Math.ceil(this.filteredOrder.length / this.pageSize));
    this.pagerInfo.textContent = `${this.currentPage} / ${totalPages}`;
    this.pagerPrev.disabled = this.currentPage <= 1;
    this.pagerNext.disabled = this.currentPage >= totalPages;
  }

  // 每页数量 = 一行能放下的卡片数 × 视口内能放下的行数。
  private computePageSize(): number {
    const width = this.el.clientWidth;
    const cs = getComputedStyle(this.el);
    const gap = parseFloat(cs.columnGap) || parseFloat(cs.gap) || 8;

    let cardWidth: number;
    let cardHeight: number;
    if (this.mode === "standard") {
      cardWidth = 72;
      cardHeight = 72;
    } else {
      const padLeft = parseFloat(cs.paddingLeft) || 0;
      const padRight = parseFloat(cs.paddingRight) || 0;
      cardWidth = Math.max(60, (width - padLeft - padRight - 5 * gap) / 6);
      cardHeight = cardWidth + 110;
    }

    const cardsPerRow = Math.max(1, Math.floor((width + gap) / (cardWidth + gap)));
    const rect = this.el.getBoundingClientRect();
    const availHeight = Math.max(240, window.innerHeight - rect.top - 120);
    const rowsPerPage = Math.max(1, Math.floor((availHeight + gap) / (cardHeight + gap)));

    return Math.max(1, cardsPerRow * rowsPerPage);
  }

  private updateModeBtn(): void {
    this.modeBtn.textContent = this.mode === "standard" ? "详细卡片" : "标准卡片";
  }

  private cardElements(): HTMLElement[] {
    return Array.from(this.el.children) as HTMLElement[];
  }

  private findCard(id: string): HTMLElement | null {
    return this.cards.get(id)?.element ?? null;
  }

  onPointerDown(e: PointerEvent, id: string, card: HTMLElement): void {
    if (this.draggingId || e.button !== 0) return;
    e.preventDefault();

    this.draggingId = id;
    this.activePointerId = e.pointerId;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // 捕获失败也不影响后续流程
    }

    document.body.style.cursor = "grabbing";

    const songCard = this.cards.get(id);
    if (this.mode === "detailed" && songCard) {
      songCard.setMode("standard");
    }
    card.classList.add("floating");

    const rect = card.getBoundingClientRect();
    this.grabOffset = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.dragMeta = this.cardElements().map((c) => {
      const r = c.getBoundingClientRect();
      return {
        id: c.dataset.imageId ?? "",
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    });
  }

  onPointerMove(e: PointerEvent): void {
    if (!this.draggingId || e.pointerId !== this.activePointerId) return;
    const draggedMeta = this.dragMeta.find((m) => m.id === this.draggingId);
    const card = this.draggingId ? this.findCard(this.draggingId) : null;
    if (!draggedMeta || !card) return;

    const floatLeft = e.clientX - this.grabOffset.x;
    const floatTop = e.clientY - this.grabOffset.y;
    card.style.transform = `translate(${floatLeft - draggedMeta.left}px, ${floatTop - draggedMeta.top}px)`;

    const el = document.elementFromPoint(e.clientX, e.clientY);
    const tierRow = el?.closest?.(".tier-row") as HTMLElement | null;

    if (tierRow) {
      this.clearPoolPreview();
      this.highlightTier(tierRow);
      return;
    }

    this.clearTierHighlight();
    this.clearPoolPreview();
    if (this.mode === "standard" && this.isInPool(e.clientX, e.clientY)) {
      this.applyPoolPreview(floatLeft, floatTop);
    }
  }

  onPointerUp(e: PointerEvent): void {
    if (!this.draggingId || e.pointerId !== this.activePointerId) return;
    const cardId = this.draggingId;

    const el = document.elementFromPoint(e.clientX, e.clientY);
    const tierRow = el?.closest?.(".tier-row") as HTMLElement | null;

    let target: DropTarget | null = null;
    if (tierRow) {
      const cardEl = el?.closest?.(".card") as HTMLElement | null;
      target = {
        kind: "tier",
        tierId: tierRow.dataset.tierId ?? "",
        beforeId: cardEl?.dataset.imageId ?? null,
      };
    } else if (this.isInPool(e.clientX, e.clientY)) {
      target = {
        kind: "pool",
        beforeId: this.computePoolBeforeId(
          e.clientX - this.grabOffset.x,
          e.clientY - this.grabOffset.y,
        ),
      };
    }

    this.cleanup();
    if (target) this.handlers.onCardDrop(cardId, target);
  }

  onPointerCancel(e: PointerEvent): void {
    if (!this.draggingId || e.pointerId !== this.activePointerId) return;
    this.cleanup();
  }

  private isInPool(clientX: number, clientY: number): boolean {
    const rect = this.el.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }

  private computePoolBeforeId(floatLeft: number, floatTop: number): string | null {
    const dragged = this.draggingId;
    if (!dragged) return null;
    const draggedMeta = this.dragMeta.find((m) => m.id === dragged);
    if (!draggedMeta) return null;
    const k = this.computeInsertIndex(
      this.dragMeta,
      floatLeft + draggedMeta.width / 2,
      floatTop + draggedMeta.height / 2,
      dragged,
    );
    const others = this.pageOrder.filter((id) => id !== dragged);
    return k < others.length ? others[k] : null;
  }

  private computeInsertIndex(
    meta: CardSnapshot[],
    centerX: number,
    centerY: number,
    skipId: string | null,
  ): number {
    let k = 0;
    for (const m of meta) {
      if (skipId && m.id === skipId) continue;
      const cx = m.left + m.width / 2;
      const cy = m.top + m.height / 2;
      if (Math.abs(cy - centerY) < m.height / 2) {
        if (cx < centerX) k++;
      } else if (cy < centerY) {
        k++;
      }
    }
    return k;
  }

  private applyPoolPreview(floatLeft: number, floatTop: number): void {
    const dragged = this.draggingId;
    if (!dragged) return;
    const draggedMeta = this.dragMeta.find((m) => m.id === dragged);
    if (!draggedMeta) return;

    const k = this.computeInsertIndex(
      this.dragMeta,
      floatLeft + draggedMeta.width / 2,
      floatTop + draggedMeta.height / 2,
      dragged,
    );
    const others = this.pageOrder.filter((id) => id !== dragged);
    const targetOrder = [...others];
    targetOrder.splice(k, 0, dragged);

    for (const m of this.dragMeta) {
      if (m.id === dragged) continue;
      const card = this.findCard(m.id);
      if (!card) continue;
      const newIndex = targetOrder.indexOf(m.id);
      const target = this.dragMeta[newIndex];
      if (!target) continue;
      const dx = target.left - m.left;
      const dy = target.top - m.top;
      card.style.transform = dx === 0 && dy === 0 ? "" : `translate(${dx}px, ${dy}px)`;
    }
  }

  private clearPoolPreview(): void {
    for (const m of this.dragMeta) {
      if (m.id === this.draggingId) continue;
      const card = this.findCard(m.id);
      if (card) card.style.transform = "";
    }
  }

  private highlightTier(row: HTMLElement): void {
    this.clearTierHighlight();
    this.hoverTierRow = row;
    row.classList.add("dragover");
  }

  private clearTierHighlight(): void {
    if (this.hoverTierRow) {
      this.hoverTierRow.classList.remove("dragover");
      this.hoverTierRow = null;
    }
  }

  private cleanup(): void {
    this.clearTierHighlight();
    this.clearPoolPreview();

    const dragged = this.draggingId ? this.cards.get(this.draggingId) : null;
    if (dragged && this.mode === "detailed" && this.draggingId && this.poolOrder.includes(this.draggingId)) {
      dragged.setMode("detailed");
    }

    const card = this.draggingId ? this.findCard(this.draggingId) : null;
    if (card) {
      card.classList.remove("floating");
      card.style.transform = "";
    }
    this.draggingId = null;
    this.activePointerId = null;
    this.dragMeta = [];
    document.body.style.cursor = "";
  }
}
