// 卡片类：承载歌曲数据，支持「标准卡片」与「详细卡片」两种展示形态。

import type { Song } from "./data/song";

export type CardMode = "standard" | "detailed";

export class SongCard {
  readonly song: Song;
  readonly element: HTMLElement;
  private mode: CardMode;

  constructor(song: Song, mode: CardMode) {
    this.song = song;
    this.mode = mode;
    this.element = document.createElement("div");
    this.element.className = "card";
    this.element.dataset.imageId = song.id;
    this.element.title = song.title;
    this.applyMode();
  }

  get id(): string {
    return this.song.id;
  }

  getMode(): CardMode {
    return this.mode;
  }

  setMode(mode: CardMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.applyMode();
  }

  private applyMode(): void {
    this.element.classList.toggle("card-detailed", this.mode === "detailed");
    this.element.innerHTML = "";
    if (this.mode === "standard") this.renderStandard();
    else this.renderDetailed();
  }

  private buildBg(): HTMLElement {
    const bg = document.createElement("div");
    bg.className = "card-bg";
    const img = document.createElement("img");
    img.src = this.song.bg;
    img.alt = this.song.title;
    img.draggable = false;
    bg.appendChild(img);
    return bg;
  }

  private renderStandard(): void {
    const bg = this.buildBg();
    if (this.song.dif === "Re:Master") bg.classList.add("remaster");
    this.element.appendChild(bg);

    const badge = document.createElement("span");
    badge.className = "card-badge " + (this.song.type === "Standard" ? "sd" : "dx");
    badge.textContent = this.song.type === "Standard" ? "SD" : "DX";
    this.element.appendChild(badge);
  }

  private renderDetailed(): void {
    this.element.appendChild(this.buildBg());

    this.element.appendChild(this.row(
      this.cell(this.song.dif, "dif"),
      this.cell(this.song.lv, "lv"),
    ));

    const title = document.createElement("div");
    title.className = "card-title";
    title.textContent = this.song.title;
    this.element.appendChild(title);

    const artist = document.createElement("div");
    artist.className = "card-artist";
    artist.textContent = this.song.artist;
    this.element.appendChild(artist);

    const type = document.createElement("div");
    type.className = "card-type";
    const sd = document.createElement("span");
    sd.className = "card-type-tag sd" + (this.song.type === "Standard" ? " active" : "");
    sd.textContent = "SD";
    const dx = document.createElement("span");
    dx.className = "card-type-tag dx" + (this.song.type === "DX" ? " active" : "");
    dx.textContent = "DX";
    type.append(sd, dx);
    this.element.appendChild(type);

    const des = document.createElement("div");
    des.className = "card-cell des";
    const desLabel = document.createElement("span");
    desLabel.className = "card-cell-label";
    desLabel.textContent = "NOTES DESIGNER";
    const desValue = document.createElement("span");
    desValue.className = "card-cell-value";
    desValue.textContent = this.song.des;
    des.append(desLabel, desValue);

    this.element.appendChild(this.row(
      des,
      this.cell(`BPM ${this.song.wholebpm}`, "bpm"),
    ));
  }

  private row(left: HTMLElement, right: HTMLElement): HTMLElement {
    const el = document.createElement("div");
    el.className = "card-row";
    el.append(left, right);
    return el;
  }

  private cell(value: string, cls: string): HTMLElement {
    const el = document.createElement("span");
    el.className = `card-cell ${cls}`;
    el.textContent = value;
    el.title = value;
    return el;
  }
}
