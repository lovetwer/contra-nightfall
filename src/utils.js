export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const invDamp = (a, b, lambda, dt) => b + (a - b) * Math.exp(-lambda * dt);
export const smoothstep = (min, max, v) => {
  const x = clamp((v - min) / (max - min), 0, 1);
  return x * x * (3 - 2 * x);
};
export const rand = (min = 0, max = 1) => min + Math.random() * (max - min);
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const fmt = (n, pad = 6) => String(Math.max(0, Math.floor(n))).padStart(pad, "0");
export const formatTime = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export function makeRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCanvas(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  draw(ctx, size);
  return canvas;
}

/** Small directional camera shake helper. */
export class Shake {
  constructor() {
    this.amount = 0;
    this.seed = Math.random() * 10;
  }
  add(amount) {
    this.amount = Math.min(1.8, this.amount + amount);
  }
  update(dt, time) {
    this.amount *= Math.exp(-7.5 * dt);
    if (this.amount < 0.001) this.amount = 0;
    const a = this.amount;
    return {
      x: Math.sin(time * 71 + this.seed) * a * 0.18 + Math.sin(time * 131.7) * a * 0.06,
      y: Math.cos(time * 83 + this.seed) * a * 0.13 + Math.sin(time * 147) * a * 0.045,
      roll: Math.sin(time * 57 + this.seed) * a * 0.012,
    };
  }
}

export const zoneForX = (x) => {
  if (x < 64) return 0;
  if (x < 124) return 1;
  return 2;
};

export const ZONES = [
  {
    id: 0,
    index: "01",
    title: "黑暗丛林",
    en: "THE DARK JUNGLE",
    desc: "穿过被迷雾吞噬的边境丛林，摧毁敌军前哨。",
    objective: "突破丛林防线",
  },
  {
    id: 1,
    index: "02",
    title: "沉没神庙",
    en: "SUNKEN TEMPLE",
    desc: "越过断裂的古老石桥，在雨林深处的遗迹中继续推进。",
    objective: "穿越沉没神庙",
  },
  {
    id: 2,
    index: "03",
    title: "黑曜堡垒",
    en: "OBSIDIAN FORTRESS",
    desc: "敌军最后的防线。找到反应堆，终结暴君。",
    objective: "摧毁暴君核心",
  },
];
