// 右侧「未分类图片」面板：负责未分类图片的渲染、池内排序（Pointer Events）与拖入等级。

import { createPointerCard, type PointerCardHandlers } from "../shared/cards";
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

export class PoolPanel implements PointerCardHandlers {
  private readonly el: HTMLElement;
  private poolOrder: string[] = [];
  private draggingId: string | null = null;
  private activePointerId: number | null = null;
  private dragMeta: CardSnapshot[] = [];
  private grabOffset = { x: 0, y: 0 };
  private hoverTierRow: HTMLElement | null = null;

  constructor(private readonly handlers: PoolPanelHandlers) {
    this.el = document.getElementById("pool")!;
  }

  render(pool: string[]): void {
    this.poolOrder = pool;
    this.el.innerHTML = "";
    for (const id of pool) this.el.appendChild(createPointerCard(id, this));
  }

  private cards(): HTMLElement[] {
    return Array.from(this.el.children) as HTMLElement[];
  }

  private findCard(id: string): HTMLElement | null {
    for (const child of Array.from(this.el.children)) {
      if ((child as HTMLElement).dataset.imageId === id) return child as HTMLElement;
    }
    return null;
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
    card.classList.add("floating");

    const rect = card.getBoundingClientRect();
    this.grabOffset = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.dragMeta = this.cards().map((c) => {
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
    if (this.isInPool(e.clientX, e.clientY)) this.applyPoolPreview(floatLeft, floatTop);
    else this.clearPoolPreview();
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
    const others = this.poolOrder.filter((id) => id !== dragged);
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
    const others = this.poolOrder.filter((id) => id !== dragged);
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
