// 歌曲/谱面数据模型（类型定义）：示例数据与真实数据共用。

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
