import { complete, type Save } from './state';

/**
 * Simpanan akun: kemajuan yang bisa dilanjutkan di perangkat lain.
 * Hanya hidup saat permainan dibuka sebagai artifact Claude; di situs mandiri semuanya diam.
 */
interface Snap {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: { fromCache: boolean };
}
interface Doc {
  onSnapshot(next: (s: Snap) => void, error?: (e: { code: string }) => void): () => void;
  set(d: Record<string, unknown>): Promise<void>;
}
interface Host {
  use(n: 'db'): Promise<{ doc(path: string): Doc } | null>;
  use(n: 'user'): Promise<{ id(): Promise<string | null> } | null>;
  use(n: 'downloads'): Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null>;
}

/** Jam, posisi, dan lama bermain selalu berubah, jadi tidak dihitung sebagai kemajuan. */
const progress = (s: Save): string => JSON.stringify({ ...s, at: 0, play: 0, hour: 0, hp: 0, pos: 0 });

/** Jeda terpendek antar tulisan, supaya satu dokumen tidak ditulis bertumpuk. */
const GAP = 15000;

export class Awan {
  /** Permainan sedang berjalan di dalam penampil Claude. */
  readonly inside: boolean;
  /** Simpanan dari akun, bila ada. Diisi sekali setelah pembacaan pertama terjawab. */
  remote: Save | null = null;
  onRemote: () => void = () => {};
  /** Menulis baru diizinkan setelah jelas simpanan mana yang diteruskan. */
  private allow = false;
  private doc: Doc | null = null;
  private next: Save | null = null;
  private mark = '';
  private flying = false;
  private timer = 0;
  private saver: Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null> | null = null;

  constructor() {
    const c = (window as { claude?: Host }).claude;
    this.inside = typeof c?.use === 'function';
    if (!c || !this.inside) return;
    this.saver = c.use('downloads').catch(() => null);
    void this.open(c).catch(() => {});
  }
  get active(): boolean {
    return !!this.doc;
  }

  private async open(c: Host): Promise<void> {
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
    const id = await user?.id();
    if (!db || !id) return;
    const doc = db.doc(`data/users/${id}/simpanan`);
    // Tunggu jawaban pasti dari server. "Tidak ada" dari tembolok bukan bukti bahwa simpanan memang kosong.
    const s = await new Promise<Snap>((ok, no) => {
      const stop = doc.onSnapshot(
        (x) => {
          if (x.metadata.fromCache) return;
          queueMicrotask(() => stop());
          ok(x);
        },
        no,
      );
    });
    this.doc = doc;
    this.remote = s.exists ? complete(s.data()) : null;
    this.onRemote();
  }

  /** Pemain sudah memilih; mulai sekarang simpanan perangkat ini yang diteruskan ke akun. */
  adopt(s?: Save): void {
    // Simpanan yang baru dibaca dari akun tidak perlu ditulis balik.
    if (s && s === this.remote) this.mark = progress(s);
    this.allow = true;
    this.remote = null;
  }

  /** Teruskan simpanan bila ada kemajuan berarti; `now` untuk saat halaman ditinggalkan. */
  push(s: Save, now = false): void {
    if (!this.doc || !this.allow) return;
    const m = progress(s);
    if (!now && m === this.mark) return;
    this.next = structuredClone(s);
    this.mark = m;
    if (now) {
      clearTimeout(this.timer);
      this.timer = 0;
    }
    if (!this.timer) void this.flush();
  }
  /** Satu tulisan pada satu waktu; berikutnya menunggu yang ini selesai lalu jeda. */
  private async flush(): Promise<void> {
    const s = this.next;
    if (this.flying || !s || !this.doc) return;
    this.flying = true;
    this.next = null;
    let wait = GAP;
    try {
      await this.doc.set(s as unknown as Record<string, unknown>);
    } catch (e) {
      const code = (e as { code?: string }).code ?? 'unavailable';
      if (/resource_exhausted|unavailable/.test(code)) {
        this.next ??= s;
        wait = GAP * 4;
      } else this.doc = null;
    }
    this.flying = false;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      void this.flush();
    }, wait);
  }

  /** Simpan foto lewat penampil Claude. `null` berarti cara ini tidak tersedia. */
  async download(filename: string, data: Blob): Promise<boolean | null> {
    const d = await this.saver;
    if (!d) return null;
    try {
      await d.save({ filename, data });
      return true;
    } catch (e) {
      return (e as { code?: string }).code === 'declined' ? false : null;
    }
  }
}
/** Dibuat sejak awal supaya jawabannya sudah ada saat dunia selesai dimuat. */
export const awan = new Awan();
