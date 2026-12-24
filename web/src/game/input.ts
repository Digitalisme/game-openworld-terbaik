/** Menyatukan keyboard, mouse, stik, dan layar sentuh menjadi satu keadaan. */
export type Device = 'kb' | 'pad' | 'touch';
export type Action = 'jump' | 'attack' | 'dodge' | 'interact' | 'skill' | 'skillNext' | 'skillPrev' | 'lock' | 'mount' | 'map' | 'pause' | 'eat' | 'photo' | 'ok' | 'back' | 'up' | 'down' | 'left' | 'right' | 'sk1' | 'sk2' | 'sk3' | 'sk4' | 'tabL' | 'tabR';

const KEYS: Record<string, Action> = {
  Space: 'jump', KeyE: 'interact', KeyF: 'interact', KeyQ: 'skill', KeyR: 'skillNext', KeyC: 'dodge', AltLeft: 'dodge', Tab: 'lock', KeyH: 'mount', KeyM: 'map', Escape: 'pause', KeyP: 'photo', KeyX: 'eat',
  Digit1: 'sk1', Digit2: 'sk2', Digit3: 'sk3', Digit4: 'sk4', KeyJ: 'attack', KeyK: 'dodge',
};
const MENU: Record<string, Action> = { Enter: 'ok', Space: 'ok', KeyE: 'ok', Escape: 'back', Backspace: 'back', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', KeyM: 'back', KeyQ: 'tabL', KeyR: 'tabR' };
/** Tata letak "standard" Gamepad API: 0 bawah, 1 kanan, 2 kiri, 3 atas. */
const PAD: Record<number, Action> = { 0: 'jump', 1: 'dodge', 2: 'attack', 3: 'interact', 4: 'mount', 5: 'skill', 8: 'map', 9: 'pause', 11: 'lock', 12: 'eat', 13: 'photo', 14: 'skillPrev', 15: 'skillNext' };
const PADMENU: Record<number, Action> = { 0: 'ok', 1: 'back', 4: 'tabL', 5: 'tabR', 8: 'back', 9: 'back', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

export class Input {
  device: Device = 'kb';
  move = { x: 0, y: 0 };
  look = { x: 0, y: 0 };
  sprint = false;
  jumpHeld = false;
  attackHeld = false;
  dive = false;
  drop = false;
  zoom = 0;
  menu = false;
  sens = 1;
  invertY = false;
  vibrate = true;
  padKind: 'xbox' | 'ps' | 'ns' = 'xbox';
  onDevice: (d: Device) => void = () => {};
  /** Diisi kontrol sentuh. */
  touch = { mx: 0, my: 0, lx: 0, ly: 0, sprint: false, jump: false, attack: false, dive: false };
  private keys = new Set<string>();
  private hits = new Set<Action>();
  mouse = { x: 0, y: 0 };
  private btn = 0;
  private padPrev: boolean[] = [];
  private repeat = new Map<Action, number>();
  private sprintLatch = false;
  private quiet = false;
  private lost = -1e9;
  private locked = -1e9;

  constructor(private canvas: HTMLElement) {
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' && e.code !== 'Escape') return;
      if (e.code === 'Escape' && performance.now() - this.lost < 300) return;
      this.use('kb');
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code) && !(this.menu && e.code === 'Tab')) e.preventDefault();
      if (e.repeat && !this.menu) return;
      this.keys.add(e.code);
      if (this.menu) {
        // Tombol yang sedang difokus ditangani browser sendiri.
        const a = MENU[e.code];
        if (a && !(a === 'ok' && (document.activeElement as HTMLElement)?.tagName === 'BUTTON')) this.hits.add(a);
      } else if (KEYS[e.code]) this.hits.add(KEYS[e.code]);
    });
    // Esc melepas kursor tanpa mengirim tombolnya ke halaman, jadi hilangnya kunci dianggap jeda.
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement) {
        this.locked = performance.now();
        this.refused = 0;
        // Permintaan lama bisa baru dikabulkan setelah panel terbuka; lepaskan lagi supaya tombolnya bisa diklik.
        if (this.menu || this.still) this.free();
        return;
      }
      if (!this.quiet && !this.menu) {
        this.hits.add('pause');
        this.lost = performance.now();
      }
      this.quiet = false;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.btn = 0;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (this.menu) return;
      this.use('kb');
      if (document.pointerLockElement !== canvas && !this.loose) this.grab(true);
      else {
        this.btn |= 1 << e.button;
        if (e.button === 0) this.hits.add('attack');
        if (e.button === 1) this.hits.add('lock');
      }
    });
    addEventListener('mouseup', (e) => (this.btn &= ~(1 << e.button)));
    addEventListener('mousemove', (e) => {
      // Peramban kadang mengirim satu lompatan besar tepat setelah kursor dikunci; itu bukan gerakan pemain.
      if (performance.now() - this.locked < 150 || Math.hypot(e.movementX, e.movementY) > 320) return;
      if (document.pointerLockElement === canvas || (this.btn && !this.menu)) {
        this.mouse.x += e.movementX;
        this.mouse.y += e.movementY;
      }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => (this.zoom += Math.sign(e.deltaY)), { passive: true });
    addEventListener('gamepadconnected', (e) => {
      const id = (e as GamepadEvent).gamepad.id;
      this.padKind = /054c|dualsense|dualshock|playstation/i.test(id) ? 'ps' : /057e|nintendo|pro controller|joy-con/i.test(id) ? 'ns' : 'xbox';
      this.use('pad');
    });
    // Stik terputus atau kehabisan baterai: jeda dulu, jangan biarkan tokoh diam di tengah pertarungan.
    addEventListener('gamepaddisconnected', () => {
      if (this.device !== 'pad') return;
      if (!this.menu) this.hits.add('pause');
      this.use(matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb');
    });
  }

  /** `click` bila berasal dari klik pemain; hanya penolakan semacam itu yang berarti kunci kursor memang dilarang. */
  grab(click = false): void {
    if (this.loose) return;
    const no = () => {
      if (click && ++this.refused > 1) this.loose = true;
    };
    try {
      const r = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (r?.catch) r.catch(no);
      else if (!this.canvas.requestPointerLock) no();
    } catch {
      no();
    }
  }
  /** Kunci kursor dilarang (misalnya di dalam bingkai): kamera diputar dengan menyeret, klik kiri tetap menyerang. */
  private loose = false;
  private refused = 0;
  /** Kursor harus bebas walau tidak ada panel, misalnya di mode foto. */
  still = false;
  /** Lepas kursor atas kemauan permainan sendiri, bukan karena pemain menekan Esc. */
  free(): void {
    if (!document.pointerLockElement) return;
    this.quiet = true;
    document.exitPointerLock();
  }
  use(d: Device): void {
    if (this.device !== d) {
      this.device = d;
      this.onDevice(d);
    }
  }
  press(a: Action): void {
    this.hits.add(a);
  }
  hit(a: Action): boolean {
    return this.hits.has(a);
  }
  clear(): void {
    this.hits.clear();
  }

  /** Di dalam bingkai yang melarang stik, pemanggilannya melempar galat; anggap saja tidak ada stik. */
  private pads(): (Gamepad | null)[] {
    try {
      return this.denied ? [] : [...(navigator.getGamepads?.() ?? [])];
    } catch {
      this.denied = true;
      return [];
    }
  }
  private denied = false;

  rumble(strong: number, weak: number, ms: number): void {
    if (!this.vibrate) return;
    if (this.device === 'pad') {
      const p = this.pads().find((q) => q?.connected) as unknown as { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } } | null;
      p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch?.(() => {});
    } else if (this.device === 'touch') {
      try {
        navigator.vibrate?.(Math.min(60, ms * strong));
      } catch {
        this.vibrate = false;
      }
    }
  }

  /** Panggil sekali per frame sebelum logika. */
  poll(dt: number): void {
    const k = (c: string) => (this.keys.has(c) ? 1 : 0);
    let mx = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    let my = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    const l = Math.hypot(mx, my);
    if (l > 1) {
      mx /= l;
      my /= l;
    }
    let lx = this.mouse.x * 0.0023 * this.sens;
    let ly = this.mouse.y * 0.0021 * this.sens;
    this.mouse.x = this.mouse.y = 0;
    let sprint = !!(k('ShiftLeft') || k('ShiftRight'));
    let jump = !!k('Space');
    let attack = !!(this.btn & 1) || !!k('KeyJ');
    let dive = !!(k('ControlLeft') || k('KeyC'));
    this.drop = !!k('ControlLeft');

    const pad = this.pads().find((p) => p && p.connected && p.axes.length >= 2);
    if (pad) {
      const dz = (x: number, y: number) => {
        const m = Math.hypot(x, y);
        if (m < 0.16) return [0, 0];
        const q = Math.min(1, (m - 0.16) / 0.78) / m;
        return [x * q, y * q];
      };
      const [ax, ay] = dz(pad.axes[0], pad.axes[1]);
      const [rx, ry] = dz(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
      const down = pad.buttons.map((b) => b.pressed || b.value > 0.4);
      const active = ax || ay || rx || ry || down.some(Boolean);
      if (active) this.use('pad');
      if (this.device === 'pad') {
        mx = ax;
        my = -ay;
        // Kurva halus: pelan untuk membidik, cepat untuk berputar.
        const c = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
        lx = c(rx) * 3.3 * dt * this.sens;
        ly = c(ry) * 2.3 * dt * this.sens;
        const lt = (pad.buttons[6]?.value ?? 0) > 0.3;
        const rt = (pad.buttons[7]?.value ?? 0) > 0.3;
        if (down[10] && !this.padPrev[10]) this.sprintLatch = !this.sprintLatch;
        if (Math.hypot(ax, ay) < 0.35) this.sprintLatch = false;
        sprint = rt || this.sprintLatch;
        jump = !!down[0];
        attack = !!down[2];
        dive = lt;
        this.drop = lt;
      }
      const map = this.menu ? PADMENU : PAD;
      down.forEach((d, i) => {
        if (d && !this.padPrev[i] && map[i]) this.hits.add(map[i]);
      });
      this.padPrev = down;
      if (this.menu) {
        // Stik kiri juga menggerakkan pilihan menu, dengan pengulangan.
        for (const [a, on] of [['left', ax < -0.6], ['right', ax > 0.6], ['up', ay < -0.6], ['down', ay > 0.6]] as [Action, boolean][]) {
          const t = this.repeat.get(a) ?? 0;
          if (on && t <= 0) {
            this.hits.add(a);
            this.repeat.set(a, this.repeat.has(a) && t > -0.02 ? 0.14 : 0.32);
          } else if (on) this.repeat.set(a, t - dt);
          else this.repeat.delete(a);
        }
      }
    }
    if (this.device === 'touch') {
      const t = this.touch;
      mx = t.mx;
      my = t.my;
      lx = t.lx * 0.0062 * this.sens;
      ly = t.ly * 0.0050 * this.sens;
      t.lx = t.ly = 0;
      sprint = t.sprint;
      jump = t.jump;
      attack = t.attack;
      dive = t.dive;
    }
    this.move.x = mx;
    this.move.y = my;
    this.look.x = lx;
    this.look.y = this.invertY ? -ly : ly;
    this.sprint = sprint;
    this.jumpHeld = jump;
    this.attackHeld = attack;
    this.dive = dive;
  }
}
