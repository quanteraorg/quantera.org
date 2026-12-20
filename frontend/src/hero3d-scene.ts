// The landing page's 3D scene (Remap Phase 4). Loaded on demand by hero3d.ts, never on phones, with reduced
// motion, save-data, weak hardware or 3D effects turned off. It draws only a decorative field of tiles behind the
// hero; every word and figure on the page stays HTML.
// Cost rules: device pixel ratio capped at 1.5, no antialiasing above 1x, one instanced mesh, one draw call,
// the loop stops when the tab is hidden or the hero is off screen, and dispose() frees the GPU context.
import { Color, Fog, InstancedMesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';

export interface SceneColors { bg: string; ink: string; accent: string; up: string }
export interface SceneHandle {
  start(): void;
  stop(): void;
  dispose(): void;
  /** Pointer position, each axis from −1 to 1. */
  setPointer(x: number, y: number): void;
  /** How far the hero has scrolled away, 0 to 1. */
  setScroll(p: number): void;
  /** Average frames per second over the next ~45 frames (the scene must be running). */
  measureFps(): Promise<number>;
}

const COLS = 34, ROWS = 22, GAP = 1.08;

export function createScene(canvas: HTMLCanvasElement, c: SceneColors): SceneHandle {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: dpr <= 1, powerPreference: 'low-power' });
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const bg = new Color(c.bg), ink = new Color(c.ink), accent = new Color(c.accent), up = new Color(c.up);
  const scene = new Scene();
  scene.fog = new Fog(bg, 10, 30);
  const camera = new PerspectiveCamera(38, 1, 0.1, 80);

  const geo = new PlaneGeometry(0.86, 0.86);
  geo.rotateX(-Math.PI / 2);
  const mat = new MeshBasicMaterial({ color: 0xffffff });
  const mesh = new InstancedMesh(geo, mat, COLS * ROWS);
  scene.add(mesh);

  // A seeded pattern: mostly faint ink tiles, a few gold ones and a few "up" ones, the same on every visit.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const kind: number[] = [], tmp = new Color();
  for (let i = 0; i < COLS * ROWS; i++) {
    const r = rnd(), k = r < 0.06 ? 1 : r < 0.1 ? 2 : 0; kind.push(k);
    if (k === 1) tmp.lerpColors(bg, accent, 0.6); else if (k === 2) tmp.lerpColors(bg, up, 0.45); else tmp.lerpColors(bg, ink, 0.1 + rnd() * 0.08);
    mesh.setColorAt(i, tmp);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  const o = new Object3D();
  let raf = 0, running = false, t0 = performance.now(), px = 0, py = 0, tx = 0, ty = 0, scroll = 0, w = 0, h = 0;
  const frames: number[] = []; let last = 0;

  const size = () => {
    const nw = canvas.clientWidth, nh = canvas.clientHeight;
    if (!nw || !nh || (nw === w && nh === h)) return;
    w = nw; h = nh; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(size); ro.observe(canvas);

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (last) { frames.push(now - last); if (frames.length > 90) frames.shift(); }
    last = now;
    size();
    const t = (now - t0) / 1000;
    // ease the pointer so the tilt follows smoothly
    tx += (px - tx) * 0.06; ty += (py - ty) * 0.06;
    const drift = (t * 0.25 + scroll * 5) % GAP;
    for (let r = 0, i = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++, i++) {
      const x = (q - COLS / 2) * GAP, z = (r - ROWS / 2) * GAP + drift;
      const lift = kind[i] === 1 ? 0.35 + Math.sin(t * 0.9 + i) * 0.15 : kind[i] === 2 ? 0.18 : 0;
      o.position.set(x, Math.sin(x * 0.32 + t * 0.55) * 0.22 + Math.cos(z * 0.27 + t * 0.4) * 0.18 + lift, z);
      o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    camera.position.set(tx * 2.2, 7.5 - ty * 1.2 + scroll * 2, 12 - scroll * 2);
    camera.lookAt(tx * 0.8, 0, -2);
    renderer.render(scene, camera);
  };

  return {
    start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    setPointer(x, y) { px = x; py = y; },
    setScroll(p) { scroll = p; },
    measureFps() {
      frames.length = 0;
      return new Promise(res => {
        const wait = () => frames.length >= 45 || !running ? res(frames.length ? 1000 / (frames.reduce((a, b) => a + b, 0) / frames.length) : 0) : setTimeout(wait, 100);
        setTimeout(wait, 100);
      });
    },
    dispose() {
      running = false; cancelAnimationFrame(raf); ro.disconnect();
      mesh.dispose(); geo.dispose(); mat.dispose(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
