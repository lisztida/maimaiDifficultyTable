// 左侧「各等级」面板：等级排序（手柄）、等级内/等级间图片拖拽（Pointer Events）。

import { createPointerCard, type PointerCardHandlers } from "../shared/cards";
import { textColorFor, type Tier, type DropTarget } from "../shared/state";
import { songById } from "../shared/data/store";

export interface TiersPanelHandlers {
  onRemoveTier(tierId: string): void;
  onTierLabelChange(tierId: string, label: string): void;
  onTierColorChange(tierId: string, color: string): void;
  onTierReorder(fromId: string, insertBeforeId: string | null): void;
  onCardDrop(cardId: string, target: DropTarget): void;
  onSpecialImageClick(tierId: string): void;
}

interface RowSnapshot {
  tierId: string;
  top: number;
  height: number;
}

interface CardSnapshot {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export class TiersPanel implements PointerCardHandlers {
  private readonly el: HTMLElement;
  private readonly poolAside: HTMLElement | null;
  private tiers: Tier[] = [];

  // 手柄排序状态
  private draggingTierId: string | null = null;
  private tierPointerId: number | null = null;
  private tierMeta: RowSnapshot[] = [];
  private dragGap = 0;
  private grabOffsetY = 0;

  // 图片拖拽状态
  private draggingCardId: string | null = null;
  private cardPointerId: number | null = null;
  private cardSourceTierId: string | null = null;
  private cardSourceItems: HTMLElement | null = null;
  private cardElement: HTMLElement | null = null;
  private cardMeta: CardSnapshot[] = [];
  private cardOrder: string[] = [];
  private cardGrabOffset = { x: 0, y: 0 };
  private cardTargetRow: HTMLElement | null = null;
  private cardSourceRow: HTMLElement | null = null;

  constructor(private readonly handlers: TiersPanelHandlers) {
    this.el = document.getElementById("tier-list")!;
    this.poolAside = document.querySelector(".pool");
  }

  render(tiers: Tier[]): void {
    this.tiers = tiers;
    this.el.innerHTML = "";
    for (const tier of tiers) this.el.appendChild(this.renderTier(tier));
  }

  private rows(): HTMLElement[] {
    return Array.from(this.el.children) as HTMLElement[];
  }

  private findRow(tierId: string): HTMLElement | null {
    for (const child of Array.from(this.el.children)) {
      if ((child as HTMLElement).dataset.tierId === tierId) return child as HTMLElement;
    }
    return null;
  }

  private findCardIn(items: HTMLElement, id: string): HTMLElement | null {
    for (const child of Array.from(items.children)) {
      if ((child as HTMLElement).dataset.imageId === id) return child as HTMLElement;
    }
    return null;
  }

  private renderTier(tier: Tier): HTMLElement {
    const row = document.createElement("section");
    row.className = "tier-row";
    row.dataset.tierId = tier.id;

    const handle = document.createElement("div");
    handle.className = "tier-handle";
    handle.title = "按住拖拽调整等级顺序";
    handle.addEventListener("pointerdown", (e) => this.onHandlePointerDown(e, tier.id, row));
    handle.addEventListener("pointermove", (e) => this.onHandlePointerMove(e));
    handle.addEventListener("pointerup", (e) => this.onHandlePointerUp(e));
    handle.addEventListener("pointercancel", (e) => this.onHandlePointerCancel(e));

    const label = document.createElement("div");
    label.className = "tier-label";
    label.style.backgroundColor = tier.color;
    label.style.color = textColorFor(tier.color);

    const color = document.createElement("input");
    color.type = "color";
    color.className = "tier-color";
    color.value = tier.color;
    color.title = "修改等级颜色";
    color.addEventListener("change", () => this.handlers.onTierColorChange(tier.id, color.value));

    if (tier.labelImage) {
      // 特殊等级：用图片作为等级名称
      const img = document.createElement("img");
      img.className = "tier-label-img";
      img.src = tier.labelImage;
      img.alt = "特殊等级";
      img.title = "点击更换特殊等级图片";
      img.addEventListener("click", () => this.handlers.onSpecialImageClick(tier.id));
      label.append(img, color);
    } else {
      const text = document.createElement("span");
      text.className = "tier-text";
      text.contentEditable = "true";
      text.spellcheck = false;
      text.textContent = tier.label;
      text.title = "点击编辑等级名称";
      text.addEventListener("blur", () => {
        const next = text.textContent?.trim();
        if (next) this.handlers.onTierLabelChange(tier.id, next);
        else text.textContent = tier.label;
      });
      text.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          text.blur();
        }
      });
      label.append(text, color);
    }

    const items = document.createElement("div");
    items.className = "tier-items";
    for (const id of tier.images) {
      const song = songById(id);
      if (song) items.appendChild(createPointerCard(song, "standard", this).element);
    }

    const remove = document.createElement("button");
    remove.className = "tier-remove";
    remove.textContent = "×";
    remove.title = "删除该等级（其中的图片会回到未分类）";
    remove.addEventListener("click", () => this.handlers.onRemoveTier(tier.id));

    row.append(handle, label, items, remove);
    return row;
  }

  // ---- 等级行手柄排序（Pointer Events） ----

  private onHandlePointerDown(e: PointerEvent, tierId: string, row: HTMLElement): void {
    if (this.draggingTierId || this.draggingCardId || e.button !== 0) return;
    e.preventDefault();
    this.draggingTierId = tierId;
    this.tierPointerId = e.pointerId;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // 捕获失败也不影响后续流程
    }
    document.body.style.cursor = "grabbing";
    row.classList.add("reorder-dragging");

    const rect = row.getBoundingClientRect();
    this.grabOffsetY = e.clientY - rect.top;
    this.dragGap = parseFloat(getComputedStyle(this.el).rowGap) || 0;
    this.tierMeta = this.rows().map((r) => ({
      tierId: r.dataset.tierId ?? "",
      top: r.getBoundingClientRect().top,
      height: r.getBoundingClientRect().height,
    }));
  }

  private onHandlePointerMove(e: PointerEvent): void {
    if (!this.draggingTierId || e.pointerId !== this.tierPointerId) return;
    this.applyTierReorderPreview(e.clientY);
  }

  private onHandlePointerUp(e: PointerEvent): void {
    if (!this.draggingTierId || e.pointerId !== this.tierPointerId) return;
    const fromId = this.draggingTierId;
    const insertBeforeId = this.computeTierInsertBefore(e.clientY);
    this.cleanupTierReorder();
    this.handlers.onTierReorder(fromId, insertBeforeId);
  }

  private onHandlePointerCancel(e: PointerEvent): void {
    if (!this.draggingTierId || e.pointerId !== this.tierPointerId) return;
    this.cleanupTierReorder();
  }

  private computeTierInsertBefore(clientY: number): string | null {
    const k = this.computeTierInsertIndex(clientY);
    if (k < 0) return null;
    const others = this.tiers.map((t) => t.id).filter((id) => id !== this.draggingTierId);
    return k < others.length ? others[k] : null;
  }

  private computeTierInsertIndex(clientY: number): number {
    const dragged = this.draggingTierId;
    if (!dragged) return -1;
    const draggedMeta = this.tierMeta.find((m) => m.tierId === dragged);
    if (!draggedMeta) return -1;
    const floatCenter = clientY - this.grabOffsetY + draggedMeta.height / 2;
    let k = 0;
    for (const m of this.tierMeta) {
      if (m.tierId === dragged) continue;
      if (m.top + m.height / 2 < floatCenter) k++;
    }
    return k;
  }

  private applyTierReorderPreview(clientY: number): void {
    const dragged = this.draggingTierId;
    if (!dragged) return;
    const draggedMeta = this.tierMeta.find((m) => m.tierId === dragged);
    if (!draggedMeta) return;

    const floatTop = clientY - this.grabOffsetY;
    const k = this.computeTierInsertIndex(clientY);
    if (k < 0) return;

    const others = this.tiers.map((t) => t.id).filter((id) => id !== dragged);
    const targetOrder = [...others];
    targetOrder.splice(k, 0, dragged);

    const heightById = new Map(this.tierMeta.map((m) => [m.tierId, m.height]));
    const firstTop = this.tierMeta.length ? Math.min(...this.tierMeta.map((m) => m.top)) : 0;

    let top = firstTop;
    const targetTop = new Map<string, number>();
    for (const id of targetOrder) {
      targetTop.set(id, top);
      top += (heightById.get(id) ?? 0) + this.dragGap;
    }

    for (const m of this.tierMeta) {
      const row = this.findRow(m.tierId);
      if (!row) continue;
      if (m.tierId === dragged) {
        row.style.transform = `translateY(${floatTop - m.top}px)`;
      } else {
        const delta = (targetTop.get(m.tierId) ?? m.top) - m.top;
        row.style.transform = delta === 0 ? "" : `translateY(${delta}px)`;
      }
    }
  }

  private cleanupTierReorder(): void {
    this.el
      .querySelectorAll(".reorder-dragging")
      .forEach((el) => el.classList.remove("reorder-dragging"));
    this.rows().forEach((row) => (row.style.transform = ""));
    this.draggingTierId = null;
    this.tierPointerId = null;
    this.tierMeta = [];
    document.body.style.cursor = "";
  }

  // ---- 图片拖拽（等级内排序 / 跨等级 / 回未分类） ----

  onPointerDown(e: PointerEvent, id: string, card: HTMLElement): void {
    if (this.draggingCardId || this.draggingTierId || e.button !== 0) return;
    e.preventDefault();

    const row = card.closest(".tier-row") as HTMLElement | null;
    const items = card.closest(".tier-items") as HTMLElement | null;
    if (!row || !items) return;

    this.draggingCardId = id;
    this.cardPointerId = e.pointerId;
    this.cardSourceTierId = row.dataset.tierId ?? "";
    this.cardSourceItems = items;
    this.cardElement = card;
    this.cardSourceRow = row;
    row.classList.add("drag-source");
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // 捕获失败也不影响后续流程
    }

    document.body.style.cursor = "grabbing";
    card.classList.add("floating");

    const rect = card.getBoundingClientRect();
    this.cardGrabOffset = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.cardMeta = [];
    this.cardOrder = [];
    for (const child of Array.from(items.children)) {
      const c = child as HTMLElement;
      const cid = c.dataset.imageId ?? "";
      const r = c.getBoundingClientRect();
      this.cardMeta.push({ id: cid, left: r.left, top: r.top, width: r.width, height: r.height });
      this.cardOrder.push(cid);
    }
  }

  onPointerMove(e: PointerEvent): void {
    if (!this.draggingCardId || e.pointerId !== this.cardPointerId || !this.cardElement) return;
    const items = this.cardSourceItems;
    if (!items) return;
    const draggedMeta = this.cardMeta.find((m) => m.id === this.draggingCardId);
    if (!draggedMeta) return;

    const floatLeft = e.clientX - this.cardGrabOffset.x;
    const floatTop = e.clientY - this.cardGrabOffset.y;

    const el = document.elementFromPoint(e.clientX, e.clientY);
    const tierRow = el?.closest?.(".tier-row") as HTMLElement | null;
    const overTierId = tierRow?.dataset.tierId ?? null;

    if (overTierId && overTierId === this.cardSourceTierId) {
      // 同一等级：跟随鼠标 + 让位
      this.clearCrossTargetHighlight();
      this.cardElement.classList.remove("ghost");
      this.applySameTierPreview(floatLeft, floatTop, draggedMeta);
      return;
    }

    // 跨等级 / 回池 / 其它：虚影固定到当前等级末尾
    this.clearSameTierPreview();
    this.cardElement.classList.add("ghost");
    this.applyGhostAtTierEnd(draggedMeta);
    if (tierRow) this.highlightTierRow(tierRow);
    else if (this.isOverPool(e.clientX, e.clientY)) this.highlightPool();
    else this.clearCrossTargetHighlight();
  }

  onPointerUp(e: PointerEvent): void {
    if (!this.draggingCardId || e.pointerId !== this.cardPointerId) return;
    const cardId = this.draggingCardId;

    const el = document.elementFromPoint(e.clientX, e.clientY);
    const tierRow = el?.closest?.(".tier-row") as HTMLElement | null;
    const overTierId = tierRow?.dataset.tierId ?? null;

    let target: DropTarget | null = null;
    if (overTierId && overTierId === this.cardSourceTierId) {
      const draggedMeta = this.cardMeta.find((m) => m.id === cardId);
      let beforeId: string | null = null;
      if (draggedMeta) {
        const k = this.computeCardInsertIndex(
          this.cardMeta,
          e.clientX - this.cardGrabOffset.x + draggedMeta.width / 2,
          e.clientY - this.cardGrabOffset.y + draggedMeta.height / 2,
          cardId,
        );
        const others = this.cardOrder.filter((id) => id !== cardId);
        beforeId = k < others.length ? others[k] : null;
      }
      target = { kind: "tier", tierId: this.cardSourceTierId, beforeId };
    } else if (overTierId) {
      target = { kind: "tier", tierId: overTierId, beforeId: null };
    } else if (this.isOverPool(e.clientX, e.clientY)) {
      target = { kind: "pool", beforeId: null };
    }

    this.cleanupCardDrag();
    if (target) this.handlers.onCardDrop(cardId, target);
  }

  onPointerCancel(e: PointerEvent): void {
    if (!this.draggingCardId || e.pointerId !== this.cardPointerId) return;
    this.cleanupCardDrag();
  }

  private applySameTierPreview(
    floatLeft: number,
    floatTop: number,
    draggedMeta: CardSnapshot,
  ): void {
    if (!this.cardElement) return;
    this.cardElement.style.transform = `translate(${floatLeft - draggedMeta.left}px, ${floatTop - draggedMeta.top}px)`;

    const dragged = this.draggingCardId;
    const items = this.cardSourceItems;
    if (!dragged || !items) return;

    const k = this.computeCardInsertIndex(
      this.cardMeta,
      floatLeft + draggedMeta.width / 2,
      floatTop + draggedMeta.height / 2,
      dragged,
    );
    const others = this.cardOrder.filter((id) => id !== dragged);
    const targetOrder = [...others];
    targetOrder.splice(k, 0, dragged);

    for (const m of this.cardMeta) {
      if (m.id === dragged) continue;
      const c = this.findCardIn(items, m.id);
      if (!c) continue;
      const newIndex = targetOrder.indexOf(m.id);
      const target = this.cardMeta[newIndex];
      if (!target) continue;
      const dx = target.left - m.left;
      const dy = target.top - m.top;
      c.style.transform = dx === 0 && dy === 0 ? "" : `translate(${dx}px, ${dy}px)`;
    }
  }

  private clearSameTierPreview(): void {
    const items = this.cardSourceItems;
    if (!items) return;
    for (const m of this.cardMeta) {
      if (m.id === this.draggingCardId) continue;
      const c = this.findCardIn(items, m.id);
      if (c) c.style.transform = "";
    }
  }

  private applyGhostAtTierEnd(draggedMeta: CardSnapshot): void {
    const end = this.computeGhostEndPosition();
    if (!end || !this.cardElement) return;
    this.cardElement.style.transform = `translate(${end.left - draggedMeta.left}px, ${end.top - draggedMeta.top}px)`;
  }

  private computeCardInsertIndex(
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

  private computeGhostEndPosition(): { left: number; top: number } | null {
    const items = this.cardSourceItems;
    const dragged = this.draggingCardId;
    if (!items || !dragged) return null;

    const remaining = this.cardMeta.filter((m) => m.id !== dragged);
    if (!remaining.length) {
      const self = this.cardMeta.find((m) => m.id === dragged);
      return self ? { left: self.left, top: self.top } : null;
    }

    const last = remaining.reduce((a, b) =>
      b.top > a.top || (b.top === a.top && b.left > a.left) ? b : a,
    );

    const cs = getComputedStyle(items);
    const itemsRect = items.getBoundingClientRect();
    const padLeft = parseFloat(cs.paddingLeft) || 0;
    const padRight = parseFloat(cs.paddingRight) || 0;
    const gapX = parseFloat(cs.columnGap) || parseFloat(cs.gap) || 8;
    const gapY = parseFloat(cs.rowGap) || parseFloat(cs.gap) || 8;

    const contentLeft = itemsRect.left + padLeft;
    const contentRight = itemsRect.right - padRight;

    const nextLeft = last.left + last.width + gapX;
    if (nextLeft + last.width <= contentRight + 0.5) {
      return { left: nextLeft, top: last.top };
    }
    return { left: contentLeft, top: last.top + last.height + gapY };
  }

  private highlightTierRow(row: HTMLElement): void {
    this.clearTierRowHighlight();
    this.cardTargetRow = row;
    row.classList.add("dragover");
  }

  private clearTierRowHighlight(): void {
    if (this.cardTargetRow) {
      this.cardTargetRow.classList.remove("dragover");
      this.cardTargetRow = null;
    }
  }

  private highlightPool(): void {
    this.poolAside?.classList.add("dragover");
  }

  private clearPoolHighlight(): void {
    this.poolAside?.classList.remove("dragover");
  }

  private isOverPool(clientX: number, clientY: number): boolean {
    if (!this.poolAside) return false;
    const rect = this.poolAside.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }

  private clearCrossTargetHighlight(): void {
    this.clearTierRowHighlight();
    this.clearPoolHighlight();
  }

  private cleanupCardDrag(): void {
    this.clearCrossTargetHighlight();
    this.clearSameTierPreview();
    if (this.cardSourceRow) {
      this.cardSourceRow.classList.remove("drag-source");
      this.cardSourceRow = null;
    }
    if (this.cardElement) {
      this.cardElement.classList.remove("floating", "ghost");
      this.cardElement.style.transform = "";
      this.cardElement = null;
    }
    this.draggingCardId = null;
    this.cardPointerId = null;
    this.cardSourceTierId = null;
    this.cardSourceItems = null;
    this.cardMeta = [];
    this.cardOrder = [];
    document.body.style.cursor = "";
  }
}
