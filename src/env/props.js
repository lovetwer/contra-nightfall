import * as THREE from "three";
import { makeSoftTexture, canvasTexture } from "./common.js";
import { rand, randInt } from "../utils.js";

const PICKUP_STYLE = {
  spread: { color: 0xffad45, label: "S", name: "SPREAD" },
  laser: { color: 0x60edff, label: "L", name: "LASER" },
  flame: { color: 0xff6b35, label: "F", name: "FLAME" },
  health: { color: 0x7dff9d, label: "+", name: "MEDKIT" },
  grenade: { color: 0xffd861, label: "G", name: "GRENADE" },
};

function makePickupLabel(color, label) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 128, 128);
  ctx.translate(64, 64);
  ctx.strokeStyle = `#${new THREE.Color(color).getHexString()}`;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ecfffb";
  ctx.font = '900 64px "Rajdhani", "Arial Narrow", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPickup(world, kind, x, y = 1.25, z = -1.1, options = {}) {
  const style = PICKUP_STYLE[kind] ?? PICKUP_STYLE.health;
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const glowMat = new THREE.SpriteMaterial({
    map: world.textures.soft,
    color: style.color,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(2.3);
  group.add(glow);

  const coreMat = new THREE.MeshBasicMaterial({ color: style.color, toneMapped: false });
  const innerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  if (kind === "health") {
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.12), innerMat);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.12), innerMat);
    group.add(barH, barV);
  } else if (kind === "grenade") {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 10), coreMat);
    can.rotation.z = Math.PI / 2;
    group.add(can);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), innerMat);
    cap.position.x = 0.19;
    cap.rotation.z = Math.PI / 2;
    group.add(cap);
  } else {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), coreMat);
    const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), innerMat);
    group.add(core, inner);
    core.name = "core";
    inner.name = "inner";
  }
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.015, 5, 32),
    new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: 0.8, toneMapped: false })
  );
  group.add(ring);
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.009, 4, 28),
    new THREE.MeshBasicMaterial({ color: style.color, transparent: true, opacity: 0.4, toneMapped: false })
  );
  innerRing.rotation.x = Math.PI / 2;
  group.add(innerRing);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makePickupLabel(style.color, style.label),
    transparent: true,
    depthWrite: false,
    color: 0xffffff,
    blending: THREE.NormalBlending,
  }));
  label.position.set(0, 0.02, 0.3);
  label.scale.setScalar(0.72);
  group.add(label);

  world.group.add(group);
  const pickup = {
    kind,
    name: style.name,
    x,
    y,
    z,
    baseY: y,
    group,
    ring,
    innerRing,
    glow,
    label,
    taken: false,
    phase: rand(0, Math.PI * 2),
    life: options.life ?? 0,
    temporary: options.temporary ?? false,
  };
  world.pickups.push(pickup);
  return pickup;
}

function makeCheckpoint(world, x, respawnX) {
  const group = new THREE.Group();
  group.position.set(x, 0, -2.15);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 0.24, 8), world.materials.metalDark);
  base.position.y = 0.12;
  group.add(base);
  const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 2.3, 6), world.materials.metal);
  pylon.position.y = 1.3;
  group.add(pylon);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x1e2d2b,
    metalness: 0.7,
    roughness: 0.35,
    emissive: 0x7a4518,
    emissiveIntensity: 1.2,
  });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 18), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 2.35;
  group.add(collar);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffa342).multiplyScalar(1.8),
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.012, 5, 40), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 2.35;
  group.add(ring);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffa74a,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.65, 8.5, 16, 1, true), beamMat);
  beam.position.y = 6.1;
  group.add(beam);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: world.textures.soft,
    color: 0xffa64c,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  glow.position.y = 2.35;
  glow.scale.setScalar(2.1);
  group.add(glow);
  world.group.add(group);
  const cp = {
    x,
    respawnX,
    group,
    collar,
    collarMat,
    ring,
    ringMat,
    beam,
    beamMat,
    glow,
    active: false,
    phase: rand(0, 7),
    lightColor: new THREE.Color(0xffa342),
    activeColor: new THREE.Color(0x70ffcf),
  };
  world.checkpoints.push(cp);
  return cp;
}

function makeCrate(world, x, z) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const woodMat = world.materials.wood;
  const dark = world.materials.metalDark;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.85), woodMat);
  body.position.y = 0.46;
  group.add(body);
  for (const sx of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.98, 0.92), dark);
    edge.position.set(sx * 0.42, 0.48, 0);
    group.add(edge);
  }
  for (const sy of [-1, 0.45]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.92), dark);
    brace.position.set(0, 0.45 + sy * 0.4, 0);
    group.add(brace);
  }
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.1), new THREE.MeshBasicMaterial({
    map: world.textures.hazard,
    transparent: false,
    toneMapped: false,
  }));
  stripe.position.set(0, 0.58, 0.438);
  group.add(stripe);
  world.group.add(group);
  const prop = {
    kind: "crate",
    x,
    z,
    y: 0.5,
    w: 1.05,
    h: 1.0,
    hp: 42,
    maxHp: 42,
    alive: true,
    group,
    explode: false,
    drop: Math.random() < 0.55 ? (Math.random() < 0.5 ? "health" : "grenade") : null,
    phase: rand(0, 4),
  };
  world.props.push(prop);
  return prop;
}

function makeBarrel(world, x, z) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.38, 0.9, 14), world.materials.rust);
  barrel.position.y = 0.45;
  group.add(barrel);
  for (const y of [0.17, 0.73]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.028, 5, 16), world.materials.metalDark);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    group.add(band);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.06, 12), world.materials.metalDark);
  top.position.y = 0.92;
  group.add(top);
  const warn = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), new THREE.MeshBasicMaterial({
    map: world.textures.hazard,
    toneMapped: false,
  }));
  warn.position.set(0, 0.52, 0.36);
  group.add(warn);
  const capGlow = new THREE.Mesh(new THREE.SphereGeometry(0.035, 5, 4), new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xff5a30).multiplyScalar(2),
  }));
  capGlow.position.set(0, 1.0, 0);
  group.add(capGlow);
  world.group.add(group);
  const prop = {
    kind: "barrel",
    x,
    z,
    y: 0.45,
    w: 0.82,
    h: 0.95,
    hp: 24,
    maxHp: 24,
    alive: true,
    group,
    explode: true,
    drop: Math.random() < 0.25 ? "grenade" : null,
    phase: rand(0, 4),
  };
  world.props.push(prop);
  return prop;
}

function addBird(world, x, y, z, scale = 1) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([
    0, 0, 0,
    -0.8, 0.18, 0,
    -0.35, -0.06, 0,
    0, 0, 0,
    0.8, 0.18, 0,
    0.35, -0.06, 0,
  ], 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ color: 0x101918, side: THREE.DoubleSide, fog: false });
  const bird = new THREE.Group();
  const mesh = new THREE.Mesh(geo, mat);
  bird.add(mesh);
  bird.position.set(x, y, z);
  bird.scale.setScalar(scale);
  world.group.add(bird);
  world.birds.push({ bird, mesh, x, y, z, speed: rand(0.35, 0.7), phase: rand(0, Math.PI * 2), scale });
}

function addMotes(world, cfg) {
  const {
    count, x0, x1, y0, y1, z0, z1, colorA, colorB, sizeMin, sizeMax,
    rise = 0, drift = 1, blink = 1, baseY = y0, range = y1 - y0,
  } = cfg;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);
  const cA = new THREE.Color(colorA);
  const cB = new THREE.Color(colorB);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = rand(x0, x1);
    positions[i * 3 + 1] = rand(y0, y1);
    positions[i * 3 + 2] = rand(z0, z1);
    const c = Math.random() < 0.72 ? cA : cB;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    phases[i] = rand(0, Math.PI * 2);
    sizes[i] = rand(sizeMin, sizeMax);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0), 240);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 900 },
      uRise: { value: rise },
      uDrift: { value: drift },
      uBlink: { value: blink },
      uBase: { value: baseY },
      uRange: { value: range },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uScale;
      uniform float uRise;
      uniform float uDrift;
      uniform float uBase;
      uniform float uRange;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.3 + aPhase) * 0.7 * uDrift;
        p.z += cos(uTime * 0.23 + aPhase * 1.7) * 0.35 * uDrift;
        p.y = mod(p.y - uBase + uTime * uRise, uRange) + uBase;
        p.y += cos(uTime * 0.65 + aPhase) * 0.12 * uDrift;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 0.0, 24.0);
        float twinkle = 0.45 + 0.55 * sin(uTime * 2.1 + aPhase * 5.0);
        vAlpha = mix(0.3, 1.0, twinkle) * (uRise > 0.01 ? 0.7 : 1.0);
        vColor = aColor;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p) * 2.0;
        if (d > 1.0) discard;
        float a = smoothstep(1.0, 0.1, d) * vAlpha;
        gl_FragColor = vec4(vColor, a * 0.8);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;
  world.group.add(points);
  world.motes.push({ points, mat, baseY, range, rise });
}

function addFallingLeaves(world) {
  const geo = new THREE.PlaneGeometry(0.13, 0.3);
  geo.translate(0, 0.15, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x8a8a3d,
    side: THREE.DoubleSide,
    roughness: 0.9,
    emissive: 0x151806,
    emissiveIntensity: 0.35,
  });
  const count = 68;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  world.group.add(mesh);
  const dead = [];
  for (let i = 0; i < count; i++) {
    dead.push({
      x: rand(-5, 155),
      y: rand(0.5, 12),
      z: rand(-9, 4.5),
      speed: rand(0.18, 0.55),
      phase: rand(0, Math.PI * 2),
      sway: rand(0.3, 1.1),
      rotX: rand(0, 3.14),
      rotY: rand(0, 6.28),
      rotSpeed: rand(-1.2, 1.2),
      scale: rand(0.6, 1.4),
    });
  }
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const l = dead[i];
    dummy.position.set(l.x, l.y, l.z);
    dummy.rotation.set(l.rotX, l.rotY, 0);
    dummy.scale.setScalar(l.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  world.fallingLeaves = { mesh, data: dead, dummy };
}

function addAtmosphere(world) {
  addMotes(world, {
    count: 260, x0: -6, x1: 130, y0: 0.4, y1: 7.5, z0: -7, z1: 2.8,
    colorA: 0x7dffcd, colorB: 0xffdf89, sizeMin: 0.018, sizeMax: 0.055,
    rise: 0, drift: 1, blink: 1, baseY: 0.4, range: 7.2,
  });
  addMotes(world, {
    count: 130, x0: 127, x1: 196, y0: 0.3, y1: 9, z0: -8, z1: 2.5,
    colorA: 0xff6b28, colorB: 0xffcf6b, sizeMin: 0.012, sizeMax: 0.042,
    rise: 0.3, drift: 1.3, blink: 0.7, baseY: 0.3, range: 8.7,
  });
  addFallingLeaves(world);
  for (let i = 0; i < 5; i++) {
    addBird(world, rand(-10, 150), rand(9, 16), rand(-33, -25), rand(0.8, 1.5));
  }

  // Steam vents near the fortress.
  world.steam = [];
  for (const [x, z] of [[131.8, -3.4], [149.2, -2.8], [156.4, -5.0]]) {
    for (let i = 0; i < 2; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: world.textures.smoke,
        color: 0x9fa59b,
        transparent: true,
        opacity: 0.05,
        depthWrite: false,
      }));
      sprite.position.set(x + rand(-0.3, 0.3), rand(0.3, 3.2), z + rand(-0.4, 0.4));
      sprite.scale.set(rand(1.2, 3.0), rand(1.5, 4), 1);
      world.group.add(sprite);
      world.steam.push({ sprite, baseX: x, baseZ: z, phase: rand(0, 6), speed: rand(0.2, 0.5) });
    }
  }
}

export function buildProps(world) {
  world.pickups = [];
  world.checkpoints = [];
  world.props = [];
  world.birds = [];
  world.motes = [];

  createPickup(world, "spread", 24, 1.3);
  createPickup(world, "health", 41.5, 1.3);
  createPickup(world, "grenade", 55, 1.3);
  createPickup(world, "laser", 72, 1.3);
  createPickup(world, "flame", 94, 1.3);
  createPickup(world, "health", 111.5, 1.3);
  createPickup(world, "grenade", 118, 1.3);
  createPickup(world, "laser", 134, 1.3);
  createPickup(world, "health", 148.5, 1.3);
  createPickup(world, "grenade", 151.8, 1.3);
  createPickup(world, "spread", 161.2, 1.3, -1.1);

  makeCheckpoint(world, 58.5, 59.5);
  makeCheckpoint(world, 120, 121);
  makeCheckpoint(world, 152.5, 153.5);

  for (const [x, z] of [[14, -1.5], [29, 1.55], [44, -1.45], [52, 1.45], [76, -1.4], [95, 1.5], [107, -1.45], [142, 1.5], [148, -1.3], [163, 1.4]]) {
    makeBarrel(world, x, z);
  }
  for (const [x, z] of [[20, -1.5], [36, 1.4], [50, -1.5], [85, 1.5], [100, -1.4], [118, 1.45], [137, -1.5], [151, 1.5], [166, -1.5]]) {
    makeCrate(world, x, z);
  }

  addAtmosphere(world);
}
