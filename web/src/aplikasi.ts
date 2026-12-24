/**
 * Jembatan ke pembungkus aplikasi: Electron di komputer (desktop/) dan WebView di Android (android/).
 * Di peramban biasa dan di penampil Claude, `aplikasi` bernilai null dan game memakai jalur peramban.
 */
interface Komputer {
  keluar(): void;
  /** Tanpa nilai: hanya menanyakan keadaannya. */
  penuh(on?: boolean): Promise<boolean>;
  foto(nama: string, data: ArrayBuffer): Promise<boolean>;
}
interface Android {
  foto(nama: string, base64: string): boolean;
  getar(ms: number, kuat: number, lemah: number): void;
}
export interface Aplikasi {
  /** Hanya di komputer: tutup permainan dan atur layar penuh. */
  komputer: Komputer | null;
  /** Kalimat yang memberi tahu ke mana foto disimpan. */
  tempatFoto: string;
  foto(b: Blob): Promise<boolean>;
}

const w = window as unknown as {
  nusaKomputer?: Komputer;
  nusaAndroid?: Android;
  nusaStik?: (id: string | null, axes: number[], tekan: number[]) => void;
};

const namaFoto = (): string => {
  const d = new Date();
  const n = (x: number) => String(x).padStart(2, '0');
  return `layang-nusa-${d.getFullYear()}${n(d.getMonth() + 1)}${n(d.getDate())}-${n(d.getHours())}${n(d.getMinutes())}${n(d.getSeconds())}.jpg`;
};

/**
 * WebView Android tidak selalu meneruskan stik ke Gamepad API, jadi pembungkusnya yang membaca stik
 * dan mengirim keadaannya ke sini dengan susunan tombol baku.
 */
function stikAndroid(a: Android): void {
  let pad: Record<string, unknown> | null = null;
  let nilai: number[] = [];
  // Tekanan yang lebih singkat daripada satu bingkai permainan tetap harus terbaca, jadi ditahan sejenak.
  const sampai: number[] = [];
  navigator.getGamepads = () => {
    const t = performance.now();
    if (pad) pad.buttons = nilai.map((v, i) => (v > 0.4 || t < (sampai[i] ?? 0) ? { value: v > 0.4 ? v : 1, pressed: true, touched: true } : { value: v, pressed: false, touched: v > 0 }));
    return [pad as unknown as Gamepad | null, null, null, null];
  };
  const kabar = (jenis: string, gamepad: unknown) => dispatchEvent(Object.assign(new Event(jenis), { gamepad }));
  w.nusaStik = (id, axes, tekan) => {
    const lama = pad;
    if (id === null) {
      pad = null;
      if (lama) kabar('gamepaddisconnected', lama);
      return;
    }
    const t = performance.now();
    tekan.forEach((v, i) => {
      if (v > 0.4 && !((nilai[i] ?? 0) > 0.4)) sampai[i] = t + 90;
    });
    nilai = tekan;
    pad = {
      id, axes, index: 0, connected: true, mapping: 'standard', timestamp: t, buttons: [],
      vibrationActuator: {
        playEffect: async (_: string, o: { duration: number; strongMagnitude: number; weakMagnitude: number }) => a.getar(o.duration, o.strongMagnitude, o.weakMagnitude),
      },
    };
    if (lama?.id !== id) kabar('gamepadconnected', pad);
  };
}

function cari(): Aplikasi | null {
  const k = w.nusaKomputer;
  if (k) return { komputer: k, tempatFoto: 'Foto disimpan ke folder Gambar, di dalam Layang Nusa.', foto: async (b) => k.foto(namaFoto(), await b.arrayBuffer()) };
  const a = w.nusaAndroid;
  if (!a) return null;
  stikAndroid(a);
  return {
    komputer: null,
    tempatFoto: 'Foto masuk ke galeri, di album Layang Nusa.',
    foto: (b) =>
      new Promise((ok) => {
        const r = new FileReader();
        r.onload = () => ok(a.foto(namaFoto(), String(r.result).split(',')[1] ?? ''));
        r.onerror = () => ok(false);
        r.readAsDataURL(b);
      }),
  };
}

export const aplikasi = cari();
