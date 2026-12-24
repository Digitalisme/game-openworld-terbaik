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
  /** Ujian yang sudah lulus tetapi lenteranya belum dinyalakan. */
  passed: ShrineId[];
  towers: number[];
  chests: number[];
  campChests: number[];
  camps: number[];
  feathers: number[];
  offered: number;
  kepeng: number;
  items: Record<string, number>;
  /** Ukuran terbesar tiap jenis ikan yang pernah ditangkap, dalam sentimeter. */
  fish: Record<string, number>;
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
  /** Penanda perjalanan ini dan waktu simpan terakhir, untuk membandingkan antar perangkat. */
  jid: string;
  at: number;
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
  v: 1, hero, pos: [-172, 0, 621, Math.PI], hour: 7.4, shrines: [], passed: [], towers: [], chests: [], campChests: [], camps: [], feathers: [], offered: 0, kepeng: 0,
  items: { mangga: 1, nasi: 0, jamu: 0 }, fish: {}, hp: 100, hpMax: 100, staMax: 100, asah: 0, quests: {}, tracked: 'utama', horse: false, regions: [], finale: false, play: 0, skill: 0, lessons: [], treasure: false,
  jid: Math.random().toString(36).slice(2, 12), at: Date.now(),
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
/** Lengkapi simpanan lama dengan isian baru; `null` bila bukan simpanan yang dikenal. */
export function complete(x: unknown): Save | null {
  const s = x as Save | null | undefined;
  if (!s || s.v !== 1 || !Array.isArray(s.shrines) || !Array.isArray(s.pos)) return null;
  // Simpanan dari versi awal belum punya penanda; beri penanda tetap supaya tidak dianggap perjalanan lain.
  return Object.assign(freshSave(s.hero), { jid: 'awal', at: 0 }, structuredClone(s));
}
/** Cadangan di memori bila peramban menolak penyimpanan. */
let mem: Save | null = null;
export const loadSave = (): Save | null => complete(read<Save>(K)) ?? complete(mem);
export function storeSave(s: Save): boolean {
  s.at = Date.now();
  mem = structuredClone(s);
  return write(K, s);
}
export const loadSettings = (): Settings => ({ ...defaultSettings, ...(read<Settings>(S) ?? {}) });
export const storeSettings = (s: Settings): boolean => write(S, s);
