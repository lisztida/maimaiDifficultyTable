// 歌曲目录（内存）：启动时从后端分页加载全部歌曲；debug 模式使用本地模拟数据。

import type { Song } from "./song";
import { SONGS } from "./test/songs";

export const API_BASE = "http://localhost:3001";

interface SongPage {
  items: Song[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

let songs: Song[] = [];
const map = new Map<string, Song>();

export async function loadSongs(): Promise<Song[]> {
  const debug = await loadDebug();
  songs = debug ? [...SONGS] : await fetchAllFromBackend();
  if (!debug) {
    // 后端返回的 bg 是相对路径（/covers/...），需拼上后端地址，否则图片会请求到前端。
    songs = songs.map((s) => ({ ...s, bg: s.bg.startsWith("/") ? API_BASE + s.bg : s.bg }));
  }
  map.clear();
  for (const s of songs) map.set(s.id, s);
  return songs;
}

async function loadDebug(): Promise<boolean> {
  try {
    const res = await fetch("/config.json");
    if (!res.ok) return false;
    const cfg = (await res.json()) as { debug?: boolean };
    return Boolean(cfg.debug);
  } catch {
    return false;
  }
}

async function fetchAllFromBackend(): Promise<Song[]> {
  const all: Song[] = [];
  const pageSize = 100;
  let page = 1;
  while (true) {
    const res = await fetch(`${API_BASE}/api/songs?page=${page}&pageSize=${pageSize}`);
    if (!res.ok) throw new Error(`请求歌曲数据失败：HTTP ${res.status}`);
    const data = (await res.json()) as SongPage;
    all.push(...data.items);
    if (page >= data.totalPages) break;
    page++;
  }
  return all;
}

export function allSongs(): Song[] {
  return songs;
}

export function songById(id: string): Song | undefined {
  return map.get(id);
}
