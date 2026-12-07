import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { makeRng, rand } from "../utils.js";

export const FLOOR_SEGMENTS = [
  { x0: -30, x1: 64 },
  { x0: 68, x1: 124 },
  { x0: 128, x1: 196 },
];

export const ARENA = {
  triggerX: 156,
  minX: 157.5,
  maxX: 175.5,
  bossX: 181,
  endX: 198,
};

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _vec = new THREE.Vector3();
const _scale = new THREE.Vector3();

export function transformGeometry(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, matrix = null }) {
  if (matrix) {
    geo.applyMatrix4(matrix);
  } else {
    _euler.set(rx, ry, rz);
    _quat.setFromEuler(_euler);
    _mat4.compose(_vec.set(x, y, z), _quat, _scale.set(sx, sy, sz));
    geo.applyMatrix4(_mat4);
  }
  return geo;
}

export class SceneBuilder {
  constructor(parent) {
    this.parent = parent;
    this.batches = new Map();
    this.templateCache = new Map();
  }

  define(name, material, { cast = false, receive = true, renderOrder = 0 } = {}) {
    this.batches.set(name, { material, geos: [], cast, receive, renderOrder });
  }

  add(name, geometry, transform = {}) {
    const batch = this.batches.get(name);
    if (!batch) return;
    let geo = geometry.index ? geometry.toNonIndexed() : geometry;
    transformGeometry(geo, transform);
    geo.clearGroups();
    batch.geos.push(geo);
    return geo;
  }

  finalize() {
    const meshes = [];
    for (const [name, batch] of this.batches) {
      if (!batch.geos.length) continue;
      const merged = mergeGeometries(batch.geos, false);
      if (!merged) {
        console.warn(`[world] failed to merge batch ${name}`);
        continue;
      }
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, batch.material);
      mesh.castShadow = batch.cast;
      mesh.receiveShadow = batch.receive;
      mesh.renderOrder = batch.renderOrder;
      this.parent.add(mesh);
      meshes.push(mesh);
      for (const geo of batch.geos) geo.dispose?.();
      batch.geos.length = 0;
    }
    return meshes;
  }
}

export function createFrondGeometry(length = 2.2, width = 0.42, droop = 0.55, segments = 7) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = t * length;
    const y = -droop * Math.pow(t, 1.85) * length + Math.sin(t * Math.PI) * 0.09;
    const taper = Math.sin(Math.min(1, t * 1.12) * Math.PI) * 0.7 + 0.3 * (1 - t);
    const w = width * taper;
    positions.push(x, y, w * 0.5);
    positions.push(x, y + 0.035, 0);
    positions.push(x, y, -w * 0.5);
    uvs.push(t, 1, t, 0.5, t, 0);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 3;
    const b = (i + 1) * 3;
    indices.push(a, b, b + 1, a, b + 1, a + 1);
    indices.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createBladeGeometry(length = 0.7, width = 0.045) {
  const positions = [
    -width, 0, 0,
    width, 0, 0,
    width * 0.4, length * 0.55, 0.03,
    -width * 0.4, length * 0.55, 0.03,
    0, length, 0.08,
  ];
  const uv = [0, 0, 1, 0, 1, 0.55, 0, 0.55, 0.5, 1];
  const indices = [0, 1, 2, 0, 2, 3, 3, 2, 4];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function canvasTexture(canvas, { repeat = false, srgb = true, aniso = 8, repeatX = 1, repeatY = 1 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = aniso;
  return tex;
}

export function makeGroundTexture(size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(9102);
  ctx.fillStyle = "#4d4b35";
  ctx.fillRect(0, 0, size, size);

  // Large tonal patches.
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 20 + rng() * 80;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const palette = ["rgba(92,92,58,.34)", "rgba(53,46,30,.35)", "rgba(74,86,54,.3)", "rgba(33,34,24,.3)"];
    g.addColorStop(0, palette[Math.floor(rng() * palette.length)]);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Soil grain.
  for (let i = 0; i < 8000; i++) {
    const tone = Math.floor(rng() * 65) + 18;
    const alpha = 0.12 + rng() * 0.32;
    ctx.fillStyle = `rgba(${tone + 12},${tone + 4},${Math.max(10, tone - 14)},${alpha})`;
    const s = rng() < 0.9 ? 1 : 2 + rng() * 2;
    ctx.fillRect(rng() * size, rng() * size, s, s);
  }

  // Dry grass and roots.
  for (let i = 0; i < 220; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 4 + rng() * 18;
    const a = -Math.PI / 2 + (rng() - 0.5) * 1.6;
    ctx.strokeStyle = `rgba(${130 + rng() * 40},${115 + rng() * 40},${60 + rng() * 25},${0.12 + rng() * 0.22})`;
    ctx.lineWidth = 0.6 + rng();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + rng() * 4, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  // Pebbles.
  for (let i = 0; i < 180; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 1 + rng() * 5;
    ctx.fillStyle = `rgba(${70 + rng() * 50},${67 + rng() * 45},${54 + rng() * 35},${0.25 + rng() * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * (0.4 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark worn path through the texture.
  const path = ctx.createLinearGradient(0, size * 0.65, 0, size * 0.9);
  path.addColorStop(0, "rgba(28,24,17,0)");
  path.addColorStop(0.5, "rgba(28,24,17,.23)");
  path.addColorStop(1, "rgba(28,24,17,0)");
  ctx.fillStyle = path;
  ctx.fillRect(0, size * 0.6, size, size * 0.35);
  return canvas;
}

export function makeStoneTexture(size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(771);
  ctx.fillStyle = "#7b7562";
  ctx.fillRect(0, 0, size, size);
  const rowH = 64;
  for (let row = 0; row < size / rowH + 1; row++) {
    const offset = row % 2 ? 70 : 0;
    for (let col = -1; col < 5; col++) {
      const x = col * 140 + offset + 4;
      const y = row * rowH + 4;
      const w = 132;
      const h = rowH - 8;
      const shade = 88 + rng() * 30;
      ctx.fillStyle = `rgb(${shade + 16},${shade + 11},${shade - 6})`;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = `rgba(24,23,18,${0.2 + rng() * 0.25})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      // Weathering.
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = `rgba(${45 + rng() * 30},${48 + rng() * 25},${35 + rng() * 18},${0.06 + rng() * 0.18})`;
        ctx.fillRect(x + rng() * w, y + rng() * h, rng() * 18, rng() * 10);
      }
      if (rng() < 0.4) {
        ctx.strokeStyle = "rgba(28,27,22,.4)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        let cx = x + rng() * w;
        let cy = y;
        ctx.moveTo(cx, cy);
        for (let k = 0; k < 4; k++) {
          cx += (rng() - 0.5) * 26;
          cy += h / 4;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    }
  }
  // Moss.
  for (let i = 0; i < 70; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 12 + rng() * 55;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${40 + rng() * 38},${68 + rng() * 40},${38 + rng() * 26},${0.18 + rng() * 0.3})`);
    g.addColorStop(1, "rgba(30,55,30,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = `rgba(${30 + rng() * 60},${30 + rng() * 55},${25 + rng() * 40},${rng() * 0.2})`;
    ctx.fillRect(rng() * size, rng() * size, rng() * 2, rng() * 2);
  }
  return canvas;
}

export function makeRockTexture(size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(5519);
  ctx.fillStyle = "#4b4a41";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 6 + rng() * 55;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const v = 45 + rng() * 55;
    g.addColorStop(0, `rgba(${v + 12},${v + 8},${v - 4},.25)`);
    g.addColorStop(1, "rgba(30,30,25,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 45; i++) {
    ctx.strokeStyle = `rgba(20,20,16,${0.16 + rng() * 0.3})`;
    ctx.lineWidth = 0.7 + rng() * 2.2;
    ctx.beginPath();
    let x = rng() * size;
    let y = rng() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (rng() - 0.5) * 70;
      y += (rng() - 0.3) * 45;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 22; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 55;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${32 + rng() * 20},${48 + rng() * 26},${30 + rng() * 15},.2)`);
    g.addColorStop(1, "rgba(25,35,25,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(${20 + rng() * 70},${20 + rng() * 65},${16 + rng() * 55},${rng() * 0.3})`;
    ctx.fillRect(rng() * size, rng() * size, rng() * 2.5, rng() * 2.5);
  }
  return canvas;
}

export function makeBarkTexture(size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(7712);
  ctx.fillStyle = "#3e3022";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    ctx.strokeStyle = `rgba(${25 + rng() * 40},${18 + rng() * 30},${10 + rng() * 23},${0.2 + rng() * 0.4})`;
    ctx.lineWidth = 1 + rng() * 5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 18) {
      ctx.lineTo(x + Math.sin(y * 0.05 + i) * 6 + (rng() - 0.5) * 5, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `rgba(${70 + rng() * 30},${55 + rng() * 25},${35 + rng() * 20},${rng() * 0.3})`;
    ctx.fillRect(rng() * size, rng() * size, rng() * 6, rng() * 12);
  }
  return canvas;
}

export function makeMetalTexture(size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(8899);
  ctx.fillStyle = "#30383a";
  ctx.fillRect(0, 0, size, size);
  // Panels.
  for (let y = 0; y < size; y += 128) {
    for (let x = (y / 128) % 2 ? 64 : 0; x < size; x += 160) {
      ctx.fillStyle = `rgba(${38 + rng() * 15},${45 + rng() * 15},${46 + rng() * 14},.65)`;
      ctx.fillRect(x + 3, y + 3, 154, 122);
      ctx.strokeStyle = "rgba(10,14,15,.75)";
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2, y + 2, 156, 124);
      for (let i = 0; i < 4; i++) {
        const rx = x + 12 + i * 38;
        ctx.fillStyle = "rgba(8,11,12,.9)";
        ctx.beginPath();
        ctx.arc(rx, y + 11, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(120,138,136,.35)";
        ctx.beginPath();
        ctx.arc(rx - 0.5, y + 10.5, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Rivets and grime.
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${20 + rng() * 30},${23 + rng() * 32},${20 + rng() * 22},${rng() * 0.28})`;
    ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 4, 1 + rng() * 4);
  }
  // Rust blooms.
  for (let i = 0; i < 35; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 4 + rng() * 28;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${104 + rng() * 45},${48 + rng() * 25},${20 + rng() * 12},${0.2 + rng() * 0.3})`);
    g.addColorStop(1, "rgba(70,35,16,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Vertical grime.
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const h = 20 + rng() * 150;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(8,10,9,.18)");
    g.addColorStop(1, "rgba(8,10,9,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, rng() * size, 1 + rng() * 4, h);
  }
  return canvas;
}

export function makeWoodTexture(size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rng = makeRng(313);
  ctx.fillStyle = "#674a2d";
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 43) {
    ctx.fillStyle = `rgba(${75 + rng() * 25},${53 + rng() * 18},${30 + rng() * 12},.5)`;
    ctx.fillRect(0, y, size, 40);
    ctx.strokeStyle = "rgba(28,18,10,.65)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y + 41);
    ctx.lineTo(size, y + 41);
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      ctx.strokeStyle = `rgba(45,30,17,${0.15 + rng() * 0.25})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const yy = y + rng() * 35;
      ctx.moveTo(0, yy);
      ctx.bezierCurveTo(size * 0.3, yy + rng() * 5, size * 0.6, yy - rng() * 5, size, yy + rng() * 4);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.strokeStyle = "rgba(35,24,14,.7)";
    ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + k * 3, 12 + k * 5, 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  return canvas;
}

export function makeHazardTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#151512";
  ctx.fillRect(0, 0, 512, 128);
  ctx.save();
  for (let x = -130; x < 640; x += 64) {
    ctx.fillStyle = "#d8a02e";
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 34, 128);
    ctx.lineTo(x + 130, 0);
    ctx.lineTo(x + 96, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Wear.
  const rng = makeRng(13);
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rng() * 0.35})`;
    ctx.fillRect(rng() * 512, rng() * 128, rng() * 5, rng() * 3);
  }
  return canvas;
}

export function makeTextTexture(text, subtext = "", color = "#d8e9e5", width = 512, height = 160) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.font = `900 ${Math.floor(height * 0.4)}px "Arial Narrow", Impact, sans-serif`;
  ctx.fillText(text, width / 2, height * 0.4);
  if (subtext) {
    ctx.fillStyle = "rgba(216,233,229,.55)";
    ctx.font = `600 ${Math.floor(height * 0.11)}px Arial, sans-serif`;
    ctx.letterSpacing = "8px";
    ctx.fillText(subtext, width / 2, height * 0.76);
  }
  return canvas;
}

export function makeSoftTexture(size = 128, inner = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(255,255,255,${inner})`);
  g.addColorStop(0.35, "rgba(255,255,255,.35)");
  g.addColorStop(0.7, "rgba(255,255,255,.06)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeFlameTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 128, 256);
  const g = ctx.createRadialGradient(64, 185, 4, 64, 165, 100);
  g.addColorStop(0, "rgba(255,255,230,1)");
  g.addColorStop(0.2, "rgba(255,218,104,.95)");
  g.addColorStop(0.5, "rgba(255,119,35,.6)");
  g.addColorStop(1, "rgba(180,32,8,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(64, 8);
  ctx.bezierCurveTo(108, 82, 105, 155, 64, 238);
  ctx.bezierCurveTo(23, 155, 20, 82, 64, 8);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeSmokeTexture(size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const rng = makeRng(133);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size - 0.5) * 2;
      const ny = (y / size - 0.5) * 2;
      const d = Math.sqrt(nx * nx + ny * ny);
      let n = 0;
      let amp = 0.5;
      let freq = 4;
      for (let o = 0; o < 4; o++) {
        n += Math.sin(nx * freq + rng() * 0.3) * Math.cos(ny * freq * 1.3 - rng() * 0.2) * amp;
        amp *= 0.5;
        freq *= 2;
      }
      const alpha = Math.max(0, (1 - d) * (0.5 + n * 0.5)) * 255;
      const i = (y * size + x) * 4;
      img.data[i] = 220;
      img.data[i + 1] = 220;
      img.data[i + 2] = 215;
      img.data[i + 3] = alpha;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function applyWind(material, uniforms, strength = 0.08) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uniforms.time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWindTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float windMask = smoothstep(0.4, 8.0, transformed.y);
        float windWave = sin(uWindTime * 1.25 + transformed.x * 0.34 + transformed.z * 0.27);
        float windWave2 = cos(uWindTime * 0.82 + transformed.x * 0.17 - transformed.z * 0.31);
        transformed.x += windWave * ${strength.toFixed(3)} * (0.13 + windMask);
        transformed.z += windWave2 * ${(strength * 0.55).toFixed(3)} * (0.1 + windMask);`
      );
  };
  material.customProgramCacheKey = () => `wind-${strength}`;
  return material;
}

export function createWaterMaterial(colorA = 0x0d3030, colorB = 0x2a695e) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
      }
      void main() {
        float n = noise(vUv * vec2(13.0, 7.0) + vec2(uTime * 0.12, uTime * 0.06));
        float n2 = noise(vUv * vec2(38.0, 19.0) - vec2(uTime * 0.17, uTime * 0.09));
        float ripple = sin(vUv.x * 55.0 + n * 8.0 + uTime * 1.3) * 0.5 + 0.5;
        vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.9, n * 0.7 + n2 * 0.3));
        col += vec3(0.16, 0.24, 0.18) * pow(ripple, 7.0) * 0.35;
        float edge = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x) * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
        gl_FragColor = vec4(col, 0.92 * edge);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

export function createWaterfallMaterial(seed = 0) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: seed } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main() {
        vec2 uv = vUv;
        float flow = uTime * 0.45;
        float streak = noise(vec2(uv.x * 24.0, (uv.y + flow) * 5.0));
        float streak2 = noise(vec2(uv.x * 56.0 + 7.0, (uv.y + flow * 1.8) * 13.0));
        float body = smoothstep(0.22, 0.8, streak * 0.7 + streak2 * 0.3);
        float sides = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x);
        float foam = smoothstep(0.12, 0.0, uv.y) * noise(vec2(uv.x * 30.0, uTime * 2.0));
        vec3 col = mix(vec3(0.24, 0.48, 0.49), vec3(0.86, 0.96, 0.93), body * 0.8 + foam * 0.8);
        float alpha = (0.35 + body * 0.5 + foam * 0.4) * sides;
        gl_FragColor = vec4(col, alpha * 0.88);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function setupTextTexture(scene) {
  return scene;
}
