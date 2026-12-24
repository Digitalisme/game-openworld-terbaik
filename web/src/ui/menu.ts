import { aplikasi } from '../aplikasi';
import { FISH } from '../data/ikan';
import { FEATHERS, INTRO, LOADTIPS, QUESTS, SHOP, SHRINES, SHRINE_ORDER, SKILLS } from '../data/story';
import type { Game } from '../game/game';
import { freshSave, loadSave, storeSettings, type Save } from '../game/state';
import { QUALITY } from '../quality';
import { $, el } from './hud';
import { icon, logo } from './icons';

/** Layar judul, pemilihan tokoh, jeda, peta, toko, altar, dan istirahat. */
export class Menu {
  /** Simpanan akun yang sudah diperlihatkan kepada pemain. */
  private seen: Save | null = null;
  constructor(private g: Game) {
    g.onPause = (t) => this.pause(t);
    g.onShop = () => this.shop();
    g.onAltar = () => this.altar();
    g.onRest = (at) => this.rest(at);
    g.onPhoto = (b) => this.picture(b);
    g.onTitle = () => this.title();
    g.awan.onRemote = () => this.remote();
    g.touch.onMenu = () => this.pause('misi');
    g.touch.onMap = () => g.mode === 'main' && !g.ui.open && this.pause('peta');
  }

  title(): void {
    const g = this.g;
    g.inp.free();
    g.mode = 'judul';
    g.hud.dim(false);
    g.hud.show(false);
    g.touch.show(false);
    const s = loadSave();
    // Simpanan akun ditawarkan bila lebih baru, atau bila ia perjalanan yang berbeda.
    const r = (this.seen = g.awan.remote);
    const other = r && s && r.jid !== s.jid ? r : null;
    const best = r && (!s || (r.jid === s.jid && r.at > s.at)) ? r : s;
    const e = el('div', 'layar-penuh judul');
    e.innerHTML = `<div class="kep"><div class="logo">${logo()}</div><h1 class="aksara" aria-label="Layang Nusa" lang="jv">ꦭꦪꦁꦤꦸꦱ</h1><p class="bio">Terbangkan layangan terakhir Kakek Wira dan nyalakan tujuh lentera Kepulauan Nusa.</p></div><nav aria-label="Menu utama"></nav><p class="alat">Mainkan dengan stik, layar sentuh, atau keyboard dan mouse. ${g.awan.active ? 'Kemajuanmu tersimpan di akun Claude, jadi bisa dilanjutkan di perangkat lain.' : 'Tersimpan otomatis di perangkat ini.'}</p>`;
    const nav = $('nav', e);
    const add = (t: string, f: () => void, main = false) => {
      const b = el('button', `tbl${main ? ' utama' : ''}`);
      b.type = 'button';
      b.textContent = t;
      b.onclick = () => {
        g.snd.start();
        f();
      };
      nav.append(b);
      return b;
    };
    if (best) add(`Lanjutkan (${best.shrines.length} dari 7 lentera)`, () => this.start(best, false), true).autofocus = true;
    if (other) add(`Lanjutkan dari perangkat lain (${other.shrines.length} dari 7 lentera)`, () => this.start(other, false));
    add(best ? 'Petualangan baru' : 'Mulai petualangan', () => (best ? this.confirm('Mulai dari awal?', 'Simpanan yang ada akan diganti saat kamu mulai bermain.', 'Mulai dari awal', () => this.choose()) : this.choose()), !best);
    add('Cara bermain', () => this.help());
    add('Pengaturan', () => this.settingsAlone());
    if (!aplikasi && g.inp.device === 'touch' && document.fullscreenEnabled && !document.fullscreenElement) add('Layar penuh', () => this.full(true));
    // Hanya tampil bila dijalankan sebagai artifact Claude; di tempat lain tetap tersembunyi.
    nav.insertAdjacentHTML('beforeend', '<claude-share hidden><button type="button" class="tbl">Bagikan ke teman</button></claude-share>');
    // Di layar penuh tidak ada tombol tutup jendela, jadi aplikasinya menyediakan jalan keluar sendiri.
    if (aplikasi?.komputer) add('Keluar dari permainan', () => aplikasi?.komputer?.keluar());
    g.ui.clear();
    g.ui.push(e, null);
  }

  /** Layar penuh dan kunci orientasi mendatar; penolakan peramban diabaikan. */
  private full(on: boolean): void {
    const d = document as Document & { exitFullscreen?: () => Promise<void> };
    if (!on) return void d.exitFullscreen?.().catch(() => {});
    document.documentElement
      .requestFullscreen?.({ navigationUI: 'hide' })
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => {});
  }

  /** Jawaban simpanan akun datang: perbarui judul, atau tanyakan bila pemain sudah telanjur bermain. */
  private remote(): void {
    const g = this.g;
    const r = g.awan.remote;
    if (g.mode === 'judul') {
      if (g.ui.top?.classList.contains('judul')) this.title();
      return;
    }
    if (g.mode === 'pilih') return;
    if (!r || (r.jid === g.save.jid && r.at <= g.save.at)) return g.awan.adopt();
    const m = Math.round(r.play / 60);
    g.ask = () => this.confirm(
      'Ada perjalanan dari perangkat lain',
      `${r.shrines.length} dari 7 lentera menyala, sudah bermain ${m < 60 ? `${m} menit` : `${Math.floor(m / 60)} jam ${m % 60} menit`}. Pilih yang ingin kamu teruskan.`,
      'Teruskan yang itu',
      () => {
        this.seen = r;
        this.start(r, false);
      },
      'Tetap di sini',
      () => g.awan.adopt(),
    );
  }

  private confirm(t: string, p: string, ok: string, f: () => void, no = 'Batal', back: () => void = () => {}): void {
    const g = this.g;
    const e = el('div', 'layar-penuh hadiah', `<div role="alertdialog" aria-label="${t}"><h2>${t}</h2><p>${p}</p><div class="baris"><button type="button" class="tbl utama ya">${ok}</button><button type="button" class="tbl terang tidak" autofocus>${no}</button></div></div>`);
    const cancel = () => {
      g.ui.pop(e);
      back();
    };
    $('.ya', e).onclick = () => {
      g.ui.pop(e);
      f();
    };
    $('.tidak', e).onclick = cancel;
    g.ui.push(e, cancel);
  }

  /** Pilih Raka atau Sekar; keduanya tampil langsung di dunia. */
  private choose(): void {
    const g = this.g;
    g.mode = 'pilih';
    g.ui.clear();
    const e = el('div', 'layar-penuh pilih', '<h2>Siapa yang akan menerbangkan layangan ini?</h2><div class="dua"><button type="button" class="tbl utama" data-h="raka">Raka</button><button type="button" class="tbl utama" data-h="sekar">Sekar</button></div><button type="button" class="tbl batal">Kembali</button>');
    g.setHero('raka');
    const show = this.stage();
    e.querySelectorAll<HTMLButtonElement>('[data-h]').forEach((b) => {
      const h = b.dataset.h as 'raka' | 'sekar';
      b.onfocus = b.onpointerenter = () => show.pick(h);
      b.onclick = async () => {
        show.done();
        g.ui.pop(e);
        await g.ui.story(INTRO, 'Mulai');
        this.start(freshSave(h), true);
      };
    });
    $('.batal', e).onclick = () => {
      show.done();
      this.title();
    };
    g.ui.push(e, () => {
      show.done();
      this.title();
    });
  }
  /** Panggung kecil di kampung untuk memperlihatkan kedua tokoh. */
  private stage(): { pick: (h: string) => void; done: () => void } {
    const g = this.g;
    const [vx, vz] = g.eng.layout.village;
    const at = [vx + 0.3, vz + 25];
    const y = g.core.height(at[0], at[1]);
    const a = g.hero;
    g.setHeroPair(at[0], y, at[1]);
    const c = g.eng.cam;
    c.position.set(at[0] + 0.1, y + 1.35, at[1] + (innerWidth < innerHeight ? 5.4 : 4.1));
    c.lookAt(at[0], y + 0.82, at[1]);
    g.pos.set(at[0], y, at[1]);
    void a;
    return { pick: (h) => g.pickPair(h), done: () => g.clearPair() };
  }

  private start(s: Save, fresh: boolean): void {
    const g = this.g;
    g.ui.clear();
    g.fade = 1;
    g.fadeWant = 0;
    g.begin(s, fresh);
    // Simpanan akun yang sudah terlihat di judul berarti pemain memilih dengan sadar; kalau belum, tanyakan dulu.
    if (g.awan.active) {
      if (g.awan.remote === this.seen) g.awan.adopt(s);
      else this.remote();
    }
    if (fresh) {
      g.hud.banner('Kampung Muara', 'Pagi hari, angin dari selatan', 4200);
      g.save.regions.push('Kampung Muara');
      setTimeout(() => g.hud.toast('Ikuti penanda layangan merah menuju Kakek Wira', 'misi'), 4600);
    }
    if (g.inp.device === 'kb') g.inp.grab();
    g.persist();
  }

  private frame(title: string, tabs: [string, string][], cur: string, build: (id: string, box: HTMLElement) => void, close: () => void, foot?: [string, () => void][]): HTMLElement {
    const e = el('div', 'layar-penuh menu', '<nav><h2></h2></nav><div class="isi-menu"></div>');
    e.setAttribute('role', 'dialog');
    e.setAttribute('aria-label', title);
    const nav = $('nav', e);
    $('h2', nav).textContent = title;
    const list = el('div', 'daftar-tab');
    list.setAttribute('role', 'tablist');
    list.style.display = 'contents';
    nav.append(list);
    const box = $('.isi-menu', e);
    const go = (id: string) => {
      list.querySelectorAll('[role="tab"]').forEach((b) => b.setAttribute('aria-selected', String((b as HTMLElement).dataset.id === id)));
      box.className = 'isi-menu';
      box.innerHTML = '';
      box.scrollTop = 0;
      build(id, box);
    };
    for (const [id, t] of tabs) {
      const b = el('button', 'tab');
      b.type = 'button';
      b.textContent = t;
      b.dataset.id = id;
      b.setAttribute('role', 'tab');
      b.onclick = () => go(id);
      if (id === cur) b.autofocus = true;
      list.append(b);
    }
    for (const [t, f] of foot ?? []) {
      const b = el('button', 'tab');
      b.type = 'button';
      b.textContent = t;
      b.onclick = f;
      nav.append(b);
    }
    const b = el('button', 'tbl utama');
    b.type = 'button';
    b.textContent = 'Kembali bermain';
    b.onclick = close;
    nav.append(b);
    go(cur);
    return e;
  }

  /** Hasil jepretan: pratinjau yang bisa diunduh atau dibagikan. */
  private picture(b: Blob): void {
    const g = this.g;
    const url = URL.createObjectURL(b);
    const file = new File([b], 'layang-nusa.jpg', { type: 'image/jpeg' });
    const e = el('div', 'layar-penuh hadiah jepretan', `<div role="dialog" aria-label="Hasil foto"><img src="${url}" alt="Foto yang baru kamu ambil"><p>${aplikasi?.tempatFoto ?? 'Tekan lama atau klik kanan pada gambar untuk menyimpannya.'}</p><div class="baris"><button type="button" class="tbl terang" autofocus>Kembali memotret</button></div></div>`);
    const close = () => {
      g.ui.pop(e);
      URL.revokeObjectURL(url);
    };
    const baris = $('.baris', e);
    $('button', e).onclick = close;
    const add = (t: string, f: () => void) => {
      const s = el('button', 'tbl utama', t);
      s.type = 'button';
      s.onclick = f;
      baris.prepend(s);
      return s;
    };
    if (aplikasi) {
      const s = add('Simpan foto', async () => {
        s.disabled = true;
        s.textContent = (await aplikasi!.foto(b)) ? 'Tersimpan' : 'Gagal menyimpan';
      });
    } else if (g.awan.inside) {
      // Unduhan biasa dan menu bagikan diblokir di dalam penampil Claude; pakai jalur resminya.
      const s = add('Simpan foto', async () => {
        const r = await g.awan.download('layang-nusa.jpg', b);
        if (r === null) s.remove();
        else if (r) s.textContent = 'Tersimpan';
      });
    } else {
      add('Unduh', () => {
        const a = el('a');
        a.href = url;
        a.download = 'layang-nusa.jpg';
        a.click();
      });
      if (navigator.canShare?.({ files: [file] })) add('Bagikan', () => void navigator.share({ files: [file], title: 'Layang Nusa' }).catch(() => {}));
    }
    g.ui.push(e, close);
  }

  pause(tab: string): void {
    const g = this.g;
    if (g.ui.open) return;
    g.endPhoto();
    g.persist();
    g.touch.show(false);
    g.hud.dim(true);
    g.snd.play(37, 0.6);
    const close = () => {
      g.ui.pop(e);
      g.hud.dim(false);
      g.refreshTouch();
      if (g.inp.device === 'kb') g.inp.grab();
    };
    const e = this.frame(
      'Jeda',
      [['peta', 'Peta'], ['misi', 'Misi'], ['tas', 'Bekal dan jurus'], ['cara', 'Cara bermain'], ['setelan', 'Pengaturan']],
      tab,
      (id, box) => {
        if (id === 'peta') this.map(box, close);
        else if (id === 'misi') this.quests(box);
        else if (id === 'tas') this.bag(box);
        else if (id === 'cara') box.innerHTML = `<h3>Cara bermain</h3>${g.ui.controls()}<h4>Kiat</h4><ul class="daftar">${LOADTIPS.map((t) => `<li><p>${t}</p></li>`).join('')}</ul>`;
        else this.settings(box);
      },
      close,
      [['Mode foto', () => {
        close();
        g.startPhoto();
      }], ['Simpan dan keluar', () => {
        g.persist(true);
        this.title();
      }]],
    );
    g.ui.push(e, close);
  }

  private quests(box: HTMLElement): void {
    const g = this.g;
    const s = g.save;
    const n = s.shrines.length;
    const pct = Math.round(((n / 7) * 55 + (s.feathers.length / FEATHERS.length) * 20 + (Object.values(s.quests).filter((q) => q.done).length / QUESTS.length) * 15 + (s.towers.length / 6) * 5 + (s.camps.length / 17) * 5));
    box.innerHTML = `<h3>${n === 7 ? 'Semua lentera menyala' : `${n} dari 7 lentera menyala`}</h3><p>Penjelajahan ${pct} persen, bermain selama ${Math.floor(s.play / 3600)} jam ${Math.floor((s.play / 60) % 60)} menit.</p>
      <ul class="lentera-baris">${SHRINE_ORDER.map((id) => `<li class="${g.lit(id) ? 'nyala' : ''}">${icon('lentera', 28)}<br>${SHRINES[id].place}</li>`).join('')}</ul>
      <h4>Sedang dijalani</h4><ul class="daftar jalan"></ul><h4>Sudah selesai</h4><ul class="daftar selesai"></ul>`;
    const J = $('.jalan', box);
    const D = $('.selesai', box);
    for (const q of QUESTS) {
      const st = s.quests[q.id];
      if (!st) continue;
      const li = el('li');
      if (st.done) {
        li.innerHTML = `<b>${q.title}</b>`;
        D.append(li);
        continue;
      }
      li.innerHTML = `<div class="baris"><div><b>${q.title}</b><p>${q.steps[st.step].text}</p></div></div>`;
      const b = el('button', `tbl${s.tracked === q.id ? ' utama' : ''}`);
      b.type = 'button';
      b.textContent = s.tracked === q.id ? 'Sedang diikuti' : 'Ikuti misi ini';
      b.onclick = () => {
        s.tracked = q.id;
        this.quests(box);
      };
      $('.baris', li).append(b);
      J.append(li);
    }
    if (!J.children.length) J.innerHTML = '<li><p>Belum ada misi yang berjalan. Warga dengan penanda layangan kuning butuh bantuanmu.</p></li>';
    if (!D.children.length) D.innerHTML = '<li><p>Misi yang kamu selesaikan akan tercatat di sini.</p></li>';
  }

  private bag(box: HTMLElement): void {
    const g = this.g;
    const s = g.save;
    const it = [['mangga', 'Mangga', 'Memulihkan 30 nyawa.'], ['nasi', 'Nasi goreng', 'Memulihkan 70 nyawa, serangan menguat dua menit.'], ['ikan', 'Ikan bakar', 'Memulihkan 50 nyawa.'], ['jamu', 'Jamu kuat', 'Stamina tidak berkurang satu menit.']];
    const log = s.fish ?? {};
    box.innerHTML = `<h3>Bekal</h3><p>${s.kepeng} kepeng, ${s.feathers.length - s.offered} bulu Garuda siap dipersembahkan.</p><ul class="daftar b"></ul><h4>Jurus dari lentera</h4><ul class="daftar j"></ul><h4>Catatan ikan</h4><p>${Object.keys(log).length} dari ${FISH.length} jenis tertangkap. Cari riak yang berputar di laut, sungai, dan danau.</p><ul class="lentera-baris">${FISH.map((f) => `<li class="${log[f.id] ? 'nyala' : ''}">${icon('ikan', 28)}<br>${f.name}<br>${log[f.id] ? `${log[f.id]} cm` : f.night ? 'Malam' : f.water === 'laut' ? 'Laut' : 'Air tawar'}</li>`).join('')}</ul><h4>Tubuh</h4><p>Nyawa ${s.hpMax}, stamina ${s.staMax}, keris diasah ${s.asah} kali.</p>`;
    for (const [id, n, d] of it) {
      const c = s.items[id] ?? 0;
      const li = el('li', '', `<div class="baris"><div><b>${n} ×${c}</b><p>${d}</p></div></div>`);
      const b = el('button', 'tbl');
      b.type = 'button';
      b.textContent = 'Pakai';
      b.disabled = c <= 0;
      b.onclick = () => {
        g.consume(id);
        this.bag(box);
      };
      $('.baris', li).append(b);
      $('.b', box).append(li);
    }
    for (const k of SKILLS) {
      const on = g.lit(k.from);
      $('.j', box).append(el('li', '', `<div class="baris"><div><b>${k.name}</b><p>${on ? SHRINES[k.from].giftText : `Belum terbuka. Hadiah dari ${SHRINES[k.from].name}.`}</p></div>${icon(k.icon, 34)}</div>`));
    }
  }

  /** Peta besar: geser, perbesar, jalan cepat ke lentera atau menara. */
  private map(box: HTMLElement, close: () => void): void {
    const g = this.g;
    const s = g.save;
    box.classList.add('rapat');
    box.innerHTML = `<div class="peta"><div class="kanvas"><img src="${g.eng.mapImg.src}" alt="Peta Kepulauan Nusa" width="1024" height="1024"></div><div class="info"><p>Pilih lentera menyala atau menara berpanji untuk berpindah ke sana. Ketuk tempat lain untuk memasang tanda.</p></div></div>`;
    const peta = $('.peta', box);
    const kv = $('.kanvas', box);
    const info = $('.info', box);
    let z = 1;
    const U = (x: number) => (x + 1536) / 3;
    let ox = 0;
    let oy = 0;
    const pins: HTMLElement[] = [];
    const place = () => {
      const w = peta.clientWidth;
      const h = peta.clientHeight;
      ox = Math.min(w * 0.6, Math.max(w * 0.4 - 1024 * z, ox));
      oy = Math.min(h * 0.6, Math.max(h * 0.4 - 1024 * z, oy));
      kv.style.transform = `translate(${ox}px,${oy}px) scale(${z})`;
      for (const p of pins) p.style.transform = `scale(${1 / z})`;
    };
    const pin = (x: number, zz: number, ic: string, cls: string, label: string, act?: () => void) => {
      const b = el('button', `pin ${cls}`, `<i>${icon(ic, 17)}</i>`);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.style.left = `${U(x)}px`;
      b.style.top = `${U(zz)}px`;
      if (act) b.onclick = act;
      else b.disabled = true;
      kv.append(b);
      pins.push(b);
    };
    const say = (title: string, text: string, btns: [string, () => void][]) => {
      info.innerHTML = '<div><b></b><p></p></div>';
      $('b', info).textContent = title;
      $('p', info).textContent = text;
      const d = el('div', 'baris');
      for (const [t, f] of btns) {
        const b = el('button', 'tbl utama');
        b.type = 'button';
        b.textContent = t;
        b.onclick = f;
        d.append(b);
      }
      info.append(d);
      (d.querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
    };
    const travel = (x: number, y: number, zz: number) => async () => {
      close();
      g.mode = 'adegan';
      g.fadeWant = 1;
      g.snd.play(27, 0.7);
      await g.wait(0.5);
      g.core.x.unmount();
      g.core.x.teleport(x, y, zz, 0);
      await g.wait(0.25);
      g.cam.snap(g.pos, 0.5);
      g.fadeWant = 0;
      g.mode = 'main';
      g.refreshTouch();
    };
    const mark = (x: number, zz: number) => () => {
      g.waypoint = { x, z: zz };
      g.hud.toast('Tanda dipasang di peta', 'misi');
      close();
    };
    const known = (x: number, zz: number) => s.towers.some((t) => Math.hypot(g.eng.layout.towers[t][0] - x, g.eng.layout.towers[t][2] - zz) < 430) || Math.hypot(g.pos.x - x, g.pos.z - zz) < 160;
    g.eng.layout.camps.forEach(([x, , zz], i) => {
      if (known(x, zz) || s.camps.includes(i)) pin(x, zz, 'kemah', s.camps.includes(i) ? 'redup' : '', 'Kemah topeng', () => say(s.camps.includes(i) ? 'Kemah yang sudah bersih' : 'Kemah topeng', s.camps.includes(i) ? 'Api unggunnya bisa dipakai beristirahat.' : 'Ada peti yang dijaga di sini.', [['Pasang tanda', mark(x, zz)]]));
    });
    for (const b of g.boats) {
      g.core.x.locate(b);
      const r = g.core.f32(g.core.x.ptr_ray(), 4);
      const [x, zz] = [r[0], r[2]];
      pin(x, zz, 'perahu', '', 'Perahu', () => say('Perahu cadik', 'Naiki untuk menyeberang ke pulau lain.', [['Pasang tanda', mark(x, zz)]]));
    }
    if (g.treasure) for (const t of g.treasures()) pin(t.x, t.z, 'peti', 'nyala', 'Harta', () => say('Harta terpendam', 'Peti atau bulu Garuda.', [['Pasang tanda', mark(t.x, t.z)]]));
    g.eng.layout.towers.forEach(([x, y, zz], i) => {
      const on = s.towers.includes(i);
      pin(x, zz, 'menara', on ? 'nyala' : 'redup', on ? 'Menara berpanji' : 'Menara bambu', () => say(on ? 'Menara berpanji' : 'Menara bambu', on ? 'Tempat bagus untuk mulai terbang.' : 'Naiki dan kibarkan panjinya untuk membuka daerah ini.', on ? [['Pergi ke sini', travel(x, y + 11.3, zz)]] : [['Pasang tanda', mark(x, zz)]]));
    });
    for (const id of SHRINE_ORDER) {
      const [x, y, zz] = g.eng.layout.shrines[id];
      const on = g.lit(id);
      pin(x, zz, 'lentera', on ? 'nyala' : '', SHRINES[id].name, () => say(SHRINES[id].name, on ? `Menyala di ${SHRINES[id].place}.` : `Ujian: ${SHRINES[id].trial}. Hadiah: ${SHRINES[id].gift}.`, on ? [['Pergi ke sini', travel(x + 10.8, y + 0.2, zz + 3)]] : [['Pasang tanda', mark(x, zz)]]));
    }
    if (g.waypoint) pin(g.waypoint.x, g.waypoint.z, 'misi', 'tanda', 'Tanda petamu', () => say('Tanda petamu', 'Ditandai biru di layar dan peta kecil.', [['Hapus tanda', () => {
      g.waypoint = null;
      this.map(box, close);
    }]]));
    const o = g.objective();
    if (o.at) pin(o.at.x, o.at.z, 'misi', 'misi-pin', `Tujuan: ${o.title}`, () => say(o.title, o.text, []));
    pin(g.pos.x, g.pos.z, 'lompat', 'aku', 'Posisimu', () => say('Kamu di sini', '', []));
    for (const [n, x, zz] of [['Kampung Muara', -172, 648], ['Candi Purnama', 250, 58], ['Gunung Kala', 110, -300], ['Danau Wening', -470, -390], ['Padang Sabana', -770, 90], ['Rimba Wanara', 600, 10], ['Pulau Mercu', 960, 940], ['Pulau Naga', -1060, 960], ['Pulau Kabut', 1090, -560], ['Gugusan Karst', -1100, -640]] as [string, number, number][]) {
      const t = el('span', 'nama');
      t.textContent = n;
      t.style.left = `${U(x)}px`;
      t.style.top = `${U(zz)}px`;
      kv.append(t);
    }
    // Ukuran baru diketahui setelah panel terpasang; pusatkan pada pemain saat itu juga.
    let siap = false;
    new ResizeObserver(() => {
      const [w, h] = [peta.clientWidth, peta.clientHeight];
      if (!w) return;
      if (!siap) {
        siap = true;
        z = Math.max(0.62, Math.min(1.1, w / 900));
        ox = w / 2 - U(g.pos.x) * z;
        oy = h / 2 - U(g.pos.z) * z;
      }
      place();
    }).observe(peta);
    const pts = new Map<number, { x: number; y: number }>();
    // Ketukan tanpa geseran memilih titik bebas untuk dipasangi tanda.
    let ketuk: { x: number; y: number } | null = null;
    peta.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button, .info')) return;
      ketuk = pts.size ? null : { x: e.clientX, y: e.clientY };
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      peta.setPointerCapture(e.pointerId);
    });
    const zoom = (k: number, cx: number, cy: number) => {
      const r = peta.getBoundingClientRect();
      const n = Math.min(3.2, Math.max(0.42, z * k));
      const [px, py] = [cx - r.left, cy - r.top];
      ox = px - ((px - ox) * n) / z;
      oy = py - ((py - oy) * n) / z;
      z = n;
      place();
    };
    peta.addEventListener('pointermove', (e) => {
      const q = pts.get(e.pointerId);
      if (!q) return;
      if (ketuk && Math.hypot(e.clientX - ketuk.x, e.clientY - ketuk.y) > 8) ketuk = null;
      if (pts.size === 2) {
        const o2 = [...pts.entries()].find(([k]) => k !== e.pointerId)![1];
        const a = Math.hypot(q.x - o2.x, q.y - o2.y);
        const b = Math.hypot(e.clientX - o2.x, e.clientY - o2.y);
        if (a > 10) zoom(b / a, (e.clientX + o2.x) / 2, (e.clientY + o2.y) / 2);
      } else {
        ox += e.clientX - q.x;
        oy += e.clientY - q.y;
        place();
      }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    const up = (e: PointerEvent) => pts.delete(e.pointerId);
    peta.addEventListener('pointerup', (e) => {
      up(e);
      if (!ketuk) return;
      ketuk = null;
      const r = peta.getBoundingClientRect();
      const x = ((e.clientX - r.left - ox) / z) * 3 - 1536;
      const zz = ((e.clientY - r.top - oy) / z) * 3 - 1536;
      if (Math.abs(x) > 1536 || Math.abs(zz) > 1536) return;
      kv.querySelector('.titik')?.remove();
      const t = el('span', 'titik');
      t.style.left = `${U(x)}px`;
      t.style.top = `${U(zz)}px`;
      kv.append(t);
      say('Titik pilihanmu', `${Math.round(Math.hypot(x - g.pos.x, zz - g.pos.z))} meter dari tempatmu berdiri.`, [['Pasang tanda', mark(x, zz)]]);
    });
    peta.addEventListener('pointercancel', up);
    peta.addEventListener('wheel', (e) => (e.preventDefault(), zoom(e.deltaY < 0 ? 1.18 : 0.85, e.clientX, e.clientY)), { passive: false });
    // Fokus keyboard/stik menggeser peta ke pin yang dipilih.
    kv.addEventListener('focusin', (e) => {
      const t = e.target as HTMLElement;
      if (!t.classList.contains('pin') || pts.size) return;
      const x = parseFloat(t.style.left) * z + ox;
      const y = parseFloat(t.style.top) * z + oy;
      const [w, h] = [peta.clientWidth, peta.clientHeight];
      if (x < 60 || x > w - 60 || y < 60 || y > h - 120) {
        ox += w / 2 - x;
        oy += h / 2 - y;
        place();
      }
    });
  }

  private settings(box: HTMLElement): void {
    const g = this.g;
    const s = g.set;
    box.innerHTML = `<h3>Pengaturan</h3><form class="setel">
      <div class="bidang"><label for="s-kualitas">Kualitas grafis</label><select id="s-kualitas">${Object.entries(QUALITY).map(([k, q]) => `<option value="${k}">${q.name}</option>`).join('')}</select></div>
      <div class="bidang"><label for="s-skala">Ketajaman gambar</label><input id="s-skala" type="range" min="0.5" max="1" step="0.05"></div>
      <div class="bidang"><label for="s-sens">Kepekaan kamera</label><input id="s-sens" type="range" min="0.3" max="2.5" step="0.1"></div>
      <div class="bidang"><label for="s-balik">Balik arah kamera atas bawah</label><input id="s-balik" type="checkbox"></div>
      <div class="bidang"><label for="s-musik">Musik</label><input id="s-musik" type="range" min="0" max="1" step="0.05"></div>
      <div class="bidang"><label for="s-suara">Suara</label><input id="s-suara" type="range" min="0" max="1" step="0.05"></div>
      <div class="bidang"><label for="s-getar">Getaran stik dan HP</label><input id="s-getar" type="checkbox"></div>
      <div class="bidang"><label for="s-mini">Tampilkan peta kecil</label><input id="s-mini" type="checkbox"></div>
      <div class="bidang"><label for="s-fps">Tampilkan laju gambar</label><input id="s-fps" type="checkbox"></div>
      ${(aplikasi ? aplikasi.komputer : document.fullscreenEnabled) ? '<div class="bidang"><label for="s-penuh">Layar penuh</label><input id="s-penuh" type="checkbox"></div>' : ''}
      </form><p class="kecil ket" style="margin-top:14px"></p>`;
    const I = (id: string) => $<HTMLInputElement>(`#s-${id}`, box);
    const q = I('kualitas') as unknown as HTMLSelectElement;
    q.value = s.quality || g.eng.q.name.toLowerCase();
    I('skala').value = String(s.scale);
    I('sens').value = String(s.sens);
    I('balik').checked = s.invertY;
    I('musik').value = String(s.music);
    I('suara').value = String(s.sfx);
    I('getar').checked = s.vibrate;
    I('mini').checked = s.minimap;
    I('fps').checked = s.fps;
    $('form', box).onsubmit = (e) => e.preventDefault();
    const ket = $('.ket', box);
    const apply = () => {
      s.scale = +I('skala').value;
      s.sens = +I('sens').value;
      s.invertY = I('balik').checked;
      s.music = +I('musik').value;
      s.sfx = +I('suara').value;
      s.vibrate = I('getar').checked;
      s.minimap = I('mini').checked;
      s.fps = I('fps').checked;
      g.inp.sens = s.sens;
      g.inp.invertY = s.invertY;
      g.inp.vibrate = s.vibrate;
      g.snd.vol.music = s.music;
      g.snd.vol.sfx = s.sfx;
      g.snd.setVolume();
      g.eng.userScale = s.scale;
      g.eng.resize();
      storeSettings(s);
    };
    box.querySelectorAll('input').forEach((i) => i.addEventListener('input', apply));
    const penuh = box.querySelector<HTMLInputElement>('#s-penuh');
    if (penuh) {
      const k = aplikasi?.komputer;
      if (k) {
        void k.penuh().then((on) => (penuh.checked = on));
        penuh.onchange = () => void k.penuh(penuh.checked);
      } else {
        penuh.checked = !!document.fullscreenElement;
        penuh.onchange = () => this.full(penuh.checked);
      }
    }
    q.addEventListener('change', () => {
      s.quality = q.value;
      const ok = storeSettings(s);
      ket.textContent = '';
      if (!ok) {
        ket.textContent = 'Peramban ini tidak mengizinkan penyimpanan, jadi kualitas tidak bisa diganti.';
        return;
      }
      const b = el('button', 'tbl utama');
      b.type = 'button';
      b.textContent = 'Muat ulang dengan kualitas baru';
      b.onclick = () => {
        g.persist();
        location.reload();
      };
      ket.append(b);
    });
  }
  private settingsAlone(): void {
    const g = this.g;
    const close = () => g.ui.pop(e);
    const e = this.frame('Layang Nusa', [['setelan', 'Pengaturan']], 'setelan', (_, b) => this.settings(b), close);
    $('nav > .tbl', e).textContent = 'Kembali';
    g.ui.push(e, close);
  }
  private help(): void {
    const g = this.g;
    const close = () => g.ui.pop(e);
    const e = this.frame('Layang Nusa', [['cara', 'Cara bermain']], 'cara', (_, b) => (b.innerHTML = `<h3>Cara bermain</h3><p>Tombol di bawah menyesuaikan perangkat yang terakhir kamu pakai.</p>${g.ui.controls()}`), close);
    $('nav > .tbl', e).textContent = 'Kembali';
    g.ui.push(e, close);
  }

  private shop(): void {
    const g = this.g;
    const s = g.save;
    const close = () => {
      g.ui.pop(e);
      g.refreshTouch();
    };
    const draw = (box: HTMLElement) => {
      box.innerHTML = `<h3>Dagangan Bu Sari</h3><p>Kamu punya ${s.kepeng} kepeng.</p><ul class="daftar"></ul>`;
      for (const it of SHOP) {
        const price = it.id === 'asah' ? it.price * (s.asah + 1) : it.price;
        const gone = (it.id === 'asah' && s.asah >= 4) || (it.id === 'peta' && g.treasure);
        const li = el('li', '', `<div class="baris"><div><b>${it.name}</b><p>${it.desc}</p></div></div>`);
        const b = el('button', 'tbl utama');
        b.type = 'button';
        b.textContent = gone ? 'Sudah lengkap' : `Beli, ${price} kepeng`;
        b.disabled = gone || s.kepeng < price;
        b.onclick = () => {
          s.kepeng -= price;
          g.snd.play(33, 0.8);
          if (it.id === 'asah') {
            s.asah++;
            g.stats();
            g.snd.play(31, 0.6);
          } else if (it.id === 'peta') g.treasure = true;
          else g.gain(it.id, 1);
          draw(box);
        };
        $('.baris', li).append(b);
        $('ul', box).append(li);
      }
    };
    g.touch.show(false);
    const e = this.frame('Warung', [['jual', 'Dagangan']], 'jual', (_, b) => draw(b), close);
    g.ui.push(e, close);
  }

  private altar(): void {
    const g = this.g;
    const s = g.save;
    const close = () => {
      g.ui.pop(e);
      g.refreshTouch();
      g.persist();
    };
    const draw = (box: HTMLElement) => {
      const n = s.feathers.length - s.offered;
      box.innerHTML = `<h3>Altar Garuda</h3><p>Tiga bulu untuk satu berkah. Kamu membawa ${n} bulu.</p><ul class="daftar"></ul>`;
      const opt = (t: string, d: string, f: () => void) => {
        const li = el('li', '', `<div class="baris"><div><b>${t}</b><p>${d}</p></div></div>`);
        const b = el('button', 'tbl utama');
        b.type = 'button';
        b.textContent = n >= 3 ? 'Persembahkan 3 bulu' : `Kurang ${3 - n} bulu`;
        b.disabled = n < 3;
        b.onclick = () => {
          s.offered += 3;
          f();
          g.stats();
          g.core.x.set_stats(s.hpMax, -1, -1, -1, -1, -1);
          g.core.x.refill();
          g.snd.play(59, 0.9);
          draw(box);
        };
        $('.baris', li).append(b);
        $('ul', box).append(li);
      };
      opt('Berkah nyawa', `Nyawa bertambah 20. Sekarang ${s.hpMax}.`, () => (s.hpMax += 20));
      opt('Berkah tenaga', `Stamina bertambah 15. Sekarang ${s.staMax}.`, () => (s.staMax += 15));
    };
    g.touch.show(false);
    const e = this.frame('Candi Purnama', [['altar', 'Altar Garuda']], 'altar', (_, b) => draw(b), close);
    g.ui.push(e, close);
  }

  private rest(at: string): void {
    const g = this.g;
    const close = () => {
      g.ui.pop(e);
      g.refreshTouch();
    };
    const until = (h: number) => async () => {
      close();
      g.mode = 'adegan';
      g.core.x.sit(1);
      g.fadeWant = 1;
      await g.wait(0.9);
      g.hour = h;
      g.core.x.set_stats(g.save.hpMax, -1, -1, -1, -1, -1);
      g.core.x.refill();
      g.setWeather(0, 'cerah');
      g.storm = 0;
      await g.wait(0.5);
      g.fadeWant = 0;
      await g.wait(0.9);
      g.core.x.sit(0);
      g.mode = 'main';
      g.snd.play(34, 0.6);
      g.hud.toast('Tubuhmu segar kembali', 'mangga');
      g.persist();
      g.refreshTouch();
    };
    g.touch.show(false);
    const e = this.frame(
      'Istirahat',
      [['istirahat', 'Beristirahat']],
      'istirahat',
      (_, box) => {
        box.innerHTML = `<h3>Beristirahat di ${at}</h3><p>Nyawa dan stamina pulih penuh, dan perjalananmu tersimpan.</p><ul class="daftar"></ul>`;
        for (const [t, d, h] of [['Sampai pagi', 'Matahari terbit di sebelah timur, warga mulai bekerja.', 6.6], ['Sampai siang', 'Langit paling terang, pandangan paling jauh.', 11], ['Sampai senja', 'Waktu terbaik untuk terbang.', 17], ['Sampai malam', 'Kunang-kunang keluar, begitu juga topeng liar.', 20.5]] as [string, string, number][]) {
          const li = el('li', '', `<div class="baris"><div><b>${t}</b><p>${d}</p></div></div>`);
          const b = el('button', 'tbl utama');
          b.type = 'button';
          b.textContent = 'Istirahat';
          b.setAttribute('aria-label', `Istirahat ${t.toLowerCase()}`);
          b.onclick = until(h);
          $('.baris', li).append(b);
          $('ul', box).append(li);
        }
      },
      close,
    );
    g.ui.push(e, close);
  }
}
