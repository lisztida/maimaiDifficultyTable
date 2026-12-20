// 共享的「图片卡片」DOM 工厂：所有图片卡片都用 Pointer Events 拖拽。

import { imageById } from "./state";

function buildCard(id: string): HTMLElement {
  const item = imageById(id);
  const card = document.createElement("div");
  card.className = "card";
  card.dataset.imageId = id;
  card.title = item?.name ?? id;

  const img = document.createElement("img");
  img.src = item?.src ?? "";
  img.alt = item?.name ?? id;
  img.draggable = false;
  card.appendChild(img);

  return card;
}

export interface PointerCardHandlers {
  onPointerDown(e: PointerEvent, id: string, card: HTMLElement): void;
  onPointerMove(e: PointerEvent): void;
  onPointerUp(e: PointerEvent): void;
  onPointerCancel(e: PointerEvent): void;
}

export function createPointerCard(id: string, handlers: PointerCardHandlers): HTMLElement {
  const card = buildCard(id);
  card.addEventListener("pointerdown", (e) => handlers.onPointerDown(e, id, card));
  card.addEventListener("pointermove", (e) => handlers.onPointerMove(e));
  card.addEventListener("pointerup", (e) => handlers.onPointerUp(e));
  card.addEventListener("pointercancel", (e) => handlers.onPointerCancel(e));
  return card;
}
