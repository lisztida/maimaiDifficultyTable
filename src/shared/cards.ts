// 共享的「图片卡片」DOM 工厂：创建 SongCard 并挂载 Pointer Events 拖拽。

import { SongCard, type CardMode } from "./card";
import type { Song } from "./data/song";

export interface PointerCardHandlers {
  onPointerDown(e: PointerEvent, id: string, card: HTMLElement): void;
  onPointerMove(e: PointerEvent): void;
  onPointerUp(e: PointerEvent): void;
  onPointerCancel(e: PointerEvent): void;
}

export function createPointerCard(
  song: Song,
  mode: CardMode,
  handlers: PointerCardHandlers,
): SongCard {
  const card = new SongCard(song, mode);
  const el = card.element;
  el.addEventListener("pointerdown", (e) => handlers.onPointerDown(e, song.id, el));
  el.addEventListener("pointermove", (e) => handlers.onPointerMove(e));
  el.addEventListener("pointerup", (e) => handlers.onPointerUp(e));
  el.addEventListener("pointercancel", (e) => handlers.onPointerCancel(e));
  return card;
}
