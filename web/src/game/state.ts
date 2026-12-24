/** Simpanan permainan di peramban, dengan migrasi aman. */
import type { ShrineId } from '../data/story';

export interface QuestState {
  step: number;
  n: number;
  done: boolean;
}
export interface Save {
  v: 1;
  hero: 'raka' | 'sekar';
  pos: [number, number, number, number];
  hour: number;
  shrines: ShrineId[];
  towers: number[];
  chests: number[];
  campChests: number[];
  camps: number[];
  feathers: number[];
  offered: number;
  kepeng: number;
  items: Record<string, number>;
  hp: number;
  hpMax: number;
  staMax: number;
  asah: number;
  quests: Record<string, QuestState>;
  tracked: string;
  horse: boolean;
  regions: string[];
  finale: boolean;
  play: number;
  skill: number;
  lessons: string[];
  treasure: boolean;
}
export interface Settings {
  quality: string;
  scale: number;
  sens: number;
  invertY: boolean;
  music: number;
  sfx: number;
  vibrate: boolean;
  minimap: boolean;
  fps: boolean;
}

export const freshSave = (hero: 'raka' | 'sekar'): Save => ({
  v: 1, hero, pos: [-196, 0, 596, 2.4], hour: 7.4, shrines: [], towers: [], chests: [], campChests: [], camps: [], feathers: [], offered: 0, kepeng: 0,
  items: { mangga: 1, nasi: 0, jamu: 0 }, hp: 100, hpMax: 100, staMax: 100, asah: 0, quests: {}, tracked: 'utama', horse: false, regions: [], finale: false, play: 0, skill: 0, lessons: [], treasure: false,
});
export const defaultSettings: Settings = { quality: '', scale: 1, sens: 1, invertY: false, music: 0.55, sfx: 0.9, vibrate: true, minimap: true, fps: false };

const K = 'layang-nusa:save';
const S = 'layang-nusa:setelan';

function read<T>(k: string): T | null {
  try {
    const s = localStorage.getItem(k);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}
function write(k: string, v: unknown): boolean {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}
export function loadSave(): Save | null {
  const s = read<Save>(K);
  return s && s.v === 1 ? { ...freshSave(s.hero), ...s } : null;
}
export const storeSave = (s: Save): boolean => write(K, s);
export const loadSettings = (): Settings => ({ ...defaultSettings, ...(read<Settings>(S) ?? {}) });
export const storeSettings = (s: Settings): boolean => write(S, s);
