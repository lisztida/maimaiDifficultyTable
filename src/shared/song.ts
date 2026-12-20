// 歌曲/谱面数据模型（卡片数据）。

export type Dif = "Master" | "Re:Master";
export type ChartType = "Standard" | "DX";

export interface Song {
  id: string;
  shortId: string;
  dif: Dif;
  type: ChartType;
  title: string;
  artist: string;
  wholebpm: string;
  bg: string;
  lv: string;
  des: string;
  version: string;
}

const DIFS: Dif[] = ["Master", "Re:Master", "Master"];
const TYPES: ChartType[] = ["Standard", "DX"];
const LVS = [
  "12.7", "13.0", "13.5", "13.9", "14.2", "14.7", "13.2",
  "12.9", "14.5", "13.4", "14.9", "13.1", "14.0", "13.8",
];
const VERSIONS = ["UNiVERSE", "FESTiVAL", "MiLK PLUS", "でらっくす", "FiNALE", "BUDDiES"];

export const SONGS: Song[] = Array.from({ length: 14 }, (_, i) => {
  const n = i + 1;
  const pad = String(n).padStart(2, "0");
  return {
    id: `song-${n}`,
    shortId: String(1000 + n),
    dif: DIFS[i % DIFS.length],
    type: TYPES[i % TYPES.length],
    title: `テスト楽曲 ${n}`,
    artist: `アーティスト${n}`,
    wholebpm: String(120 + i * 7),
    bg: `/images/${pad}.png`,
    lv: LVS[i] ?? "13.0",
    des: `譜面-${String.fromCharCode(65 + (i % 26))}`,
    version: VERSIONS[i % VERSIONS.length],
  };
});

export const SONG_MAP = new Map(SONGS.map((s) => [s.id, s]));

export function songById(id: string): Song | undefined {
  return SONG_MAP.get(id);
}
