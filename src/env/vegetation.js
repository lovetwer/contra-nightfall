import * as THREE from "three";
import { createFrondGeometry, createBladeGeometry } from "./common.js";
import { makeRng, rand, randInt } from "../utils.js";

const UP = new THREE.Vector3(0, 1, 0);

function addCylinderBetween(world, batch, a, b, radiusA, radiusB, sides = 6, material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const length = dir.length();
  if (length < 0.001) return;
  const geo = new THREE.CylinderGeometry(radiusA, radiusB, length, sides, 1);
  const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const matrix = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  world.builder.add(batch, geo, { matrix });
}

function addPalm(world, { x, z, height = 9, lean = 0.8, scale = 1, materialSet = 0 }) {
  const { builder, rng } = world;
  const segments = 5;
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    points.push(new THREE.Vector3(x + lean * Math.pow(t, 1.7) * height * 0.22, t * height, z + Math.sin(t * 2.1) * 0.15));
  }
  for (let i = 0; i < segments; i++) {
    const r0 = (0.24 - i * 0.023) * scale;
    const r1 = (0.23 - i * 0.022) * scale;
    addCylinderBetween(world, "trunk", points[i], points[i + 1], r0, r1, 7);
  }
  const crown = points[segments].clone();
  const leafBatches = ["leafDeep", "leafMid", "leafWarm"];
  const leafBatch = leafBatches[(materialSet + Math.floor(rng() * 2)) % 3];
  const fronds = 7 + Math.floor(rng() * 4);
  for (let i = 0; i < fronds; i++) {
    const yaw = (i / fronds) * Math.PI * 2 + rand(-0.2, 0.2);
    const len = rand(1.6, 2.8) * scale;
    const width = rand(0.24, 0.48) * scale;
    const tilt = rand(0.02, 0.38);
    const geo = createFrondGeometry(len, width, rand(0.45, 0.8), 7);
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, "YXZ"));
    const matrix = new THREE.Matrix4().compose(crown.clone().add(new THREE.Vector3(0, rand(-0.1, 0.16), 0)), quat, new THREE.Vector3(1, 1, 1));
    builder.add(leafBatch, geo, { matrix });
  }
  // Hanging dead fronds.
  for (let i = 0; i < 2; i++) {
    const yaw = rand(0, Math.PI * 2);
    const geo = createFrondGeometry(rand(1.1, 1.8) * scale, 0.18 * scale, 1.3, 6);
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, -0.42, "YXZ"));
    const matrix = new THREE.Matrix4().compose(crown.clone().add(new THREE.Vector3(0, -0.15, 0)), quat, new THREE.Vector3(1, 1, 1));
    builder.add("leafDark", geo, { matrix });
  }
  // Coconuts.
  for (let i = 0; i < 2; i++) {
    builder.add("bark", new THREE.SphereGeometry(0.12 * scale, 6, 5), {
      x: crown.x + rand(-0.25, 0.25),
      y: crown.y - rand(0.08, 0.35),
      z: crown.z + rand(-0.25, 0.25),
    });
  }
}

function addCanopyTree(world, { x, z, height = 12, spread = 5, scale = 1, dead = false }) {
  const { builder, rng } = world;
  const trunkCurve = new THREE.Vector3(x, 0, z);
  const points = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    points.push(new THREE.Vector3(
      x + Math.sin(t * 1.8 + x) * 0.55 * t,
      t * height * (0.62 + t * 0.05),
      z + Math.cos(t * 1.4) * 0.3 * t
    ));
  }
  for (let i = 0; i < 4; i++) {
    addCylinderBetween(world, "trunk", points[i], points[i + 1], (0.62 - i * 0.11) * scale, (0.58 - i * 0.11) * scale, 7);
  }
  const crown = points[4].clone();
  if (dead) {
    for (let i = 0; i < 6; i++) {
      const angle = rand(0, Math.PI * 2);
      const len = rand(2, 5) * scale;
      const start = crown.clone().add(new THREE.Vector3(0, rand(-1.5, 0.8), 0));
      const end = start.clone().add(new THREE.Vector3(Math.cos(angle) * len, rand(0.2, 3.5), Math.sin(angle) * len * 0.65));
      addCylinderBetween(world, "trunk", start, end, 0.16 * scale, 0.04 * scale, 5);
      if (i % 2 === 0) {
        const twigEnd = end.clone().add(new THREE.Vector3(rand(-1.4, 1.4), rand(0.4, 1.8), rand(-1, 1)));
        addCylinderBetween(world, "trunk", end, twigEnd, 0.05 * scale, 0.015 * scale, 4);
      }
    }
    return;
  }
  const leafBatches = ["leafDeep", "leafMid", "leafDeep", "leafWarm"];
  const clusters = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < clusters; i++) {
    const batch = leafBatches[Math.floor(rng() * leafBatches.length)];
    const s = rand(1.8, 3.5) * scale;
    builder.add(batch, new THREE.IcosahedronGeometry(s, 1), {
      x: crown.x + rand(-spread, spread) * scale,
      y: crown.y + rand(-1.2, 2.8) * scale,
      z: z + rand(-2.5, 2.0) * scale,
      sx: rand(0.8, 1.5),
      sy: rand(0.45, 0.9),
      sz: rand(0.8, 1.3),
      ry: rand(0, 3),
    });
  }
  // Major branches reaching out under the canopy.
  for (let i = 0; i < 3; i++) {
    const angle = rand(0, Math.PI * 2);
    const start = points[3].clone();
    const end = crown.clone().add(new THREE.Vector3(Math.cos(angle) * spread * 0.8, rand(-0.8, 0.5), Math.sin(angle) * spread * 0.5));
    addCylinderBetween(world, "trunk", start, end, 0.28 * scale, 0.07 * scale, 6);
  }
  // Moss and vine curtains.
  for (let i = 0; i < 3; i++) {
    const vx = crown.x + rand(-spread * 0.7, spread * 0.7);
    const vz = z + rand(-1.2, 1.2);
    const top = crown.y - rand(0.2, 1.4);
    const bottom = Math.max(1.2, top - rand(2.4, 6.5));
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(vx, top, vz),
      new THREE.Vector3(vx + rand(-0.3, 0.3), (top + bottom) * 0.5, vz + rand(-0.2, 0.2)),
      new THREE.Vector3(vx + rand(-0.5, 0.5), bottom, vz + rand(-0.3, 0.3)),
    ]);
    builder.add("leafDark", new THREE.TubeGeometry(curve, 16, rand(0.025, 0.06), 4, false));
  }
}

function addFern(world, { x, z, scale = 1, batch = "leafMid", height = 0.8 }) {
  const { builder } = world;
  const count = 6 + Math.floor(rand(0, 4));
  for (let i = 0; i < count; i++) {
    const yaw = (i / count) * Math.PI * 2 + rand(-0.18, 0.18);
    const len = rand(0.58, 1.3) * scale * (height / 0.8);
    const geo = createFrondGeometry(len, rand(0.11, 0.23) * scale, rand(0.65, 1.0), 6);
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(-0.1, 0.1), yaw, rand(0.26, 0.55), "YXZ"));
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x + rand(-0.12, 0.12), rand(0.08, 0.16), z + rand(-0.12, 0.12)), quat, new THREE.Vector3(1, 1, 1));
    builder.add(batch, geo, { matrix });
  }
}

function addGrass(world, { x, z, scale = 1 }) {
  const { builder } = world;
  const blades = 5 + Math.floor(rand(0, 5));
  for (let i = 0; i < blades; i++) {
    const geo = createBladeGeometry(rand(0.35, 0.85) * scale, rand(0.018, 0.045));
    const yaw = rand(0, Math.PI * 2);
    const tilt = rand(-0.22, 0.22);
    builder.add("grass", geo, {
      x: x + rand(-0.15, 0.15),
      y: 0.04,
      z: z + rand(-0.15, 0.15),
      ry: yaw,
      rz: tilt,
    });
  }
}

function addBush(world, { x, z, scale = 1, batch = "leafMid", warm = false }) {
  const { builder } = world;
  const count = 2 + Math.floor(rand(0, 4));
  for (let i = 0; i < count; i++) {
    const s = rand(0.25, 0.7) * scale;
    builder.add(warm && Math.random() < 0.3 ? "leafWarm" : batch, new THREE.IcosahedronGeometry(s, 1), {
      x: x + rand(-0.6, 0.6) * scale,
      y: s * 0.75 + rand(0, 0.1),
      z: z + rand(-0.5, 0.5) * scale,
      sx: rand(0.9, 1.5), sy: rand(0.6, 1.0), sz: rand(0.9, 1.5),
      ry: rand(0, 3),
    });
  }
}

function addGlowFlowers(world, { x, z, count = 5, color = "cyan" }) {
  const batch = color === "cyan" ? "glowCyan" : "glowWarm";
  for (let i = 0; i < count; i++) {
    const fx = x + rand(-1.8, 1.8);
    const fz = z + rand(-1.0, 1.0);
    const h = rand(0.25, 0.8);
    world.builder.add("grass", new THREE.CylinderGeometry(0.012, 0.017, h, 4), {
      x: fx, y: h * 0.5, z: fz,
    });
    world.builder.add(batch, new THREE.IcosahedronGeometry(rand(0.035, 0.075), 1), {
      x: fx, y: h + 0.03, z: fz,
      sy: 0.7,
    });
  }
}

function addMushrooms(world, { x, z, count = 3 }) {
  for (let i = 0; i < count; i++) {
    const fx = x + rand(-1.2, 1.2);
    const fz = z + rand(-0.8, 0.8);
    const h = rand(0.15, 0.36);
    world.builder.add("stoneDark", new THREE.CylinderGeometry(0.025, 0.04, h, 5), { x: fx, y: h * 0.5, z: fz });
    world.builder.add("glowCyan", new THREE.SphereGeometry(rand(0.08, 0.16), 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), {
      x: fx, y: h, z: fz, sx: 1, sy: 0.6, sz: 1,
    });
  }
}

function addVineCurtain(world, x, z, top, length, batch = "leafDark") {
  const segments = 2;
  for (let i = 0; i < 2; i++) {
    const ox = x + rand(-0.45, 0.45);
    const oz = z + rand(-0.3, 0.3);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ox, top, oz),
      new THREE.Vector3(ox + rand(-0.6, 0.6), top - length * 0.45, oz + rand(-0.2, 0.2)),
      new THREE.Vector3(ox + rand(-1.0, 1.0), top - length, oz + rand(-0.4, 0.4)),
    ]);
    world.builder.add(batch, new THREE.TubeGeometry(curve, 14, rand(0.018, 0.04), 4, false));
    if (i === 0) {
      for (let k = 0; k < 3; k++) {
        const t = rand(0.3, 0.9);
        const p = curve.getPoint(t);
        const geo = createFrondGeometry(rand(0.25, 0.55), 0.09, 0.7, 4);
        const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand(0, 6.28), rand(-0.8, 0.3), "YXZ"));
        const matrix = new THREE.Matrix4().compose(p, quat, new THREE.Vector3(1, 1, 1));
        world.builder.add(batch, geo, { matrix });
      }
    }
  }
}

function addStatueHead(world, { x, z, scale = 1.8, rotation = 0 }) {
  const { builder } = world;
  const y = 2.8 * scale;
  // Pedestal and half-buried body.
  builder.add("stoneDark", new THREE.BoxGeometry(3.6 * scale, 1.4 * scale, 2.8 * scale), { x, y: 0.7 * scale, z });
  builder.add("stone", new THREE.BoxGeometry(2.9 * scale, 4.8 * scale, 2.3 * scale), { x, y: 2.8 * scale, z, ry: rotation });
  // Face.
  builder.add("stone", new THREE.BoxGeometry(2.0 * scale, 2.3 * scale, 1.4 * scale), {
    x: x + 0.1, y: y + 1.2 * scale, z: z + 0.65 * scale, ry: rotation,
  });
  builder.add("stoneDark", new THREE.BoxGeometry(1.6 * scale, 0.18 * scale, 0.3 * scale), {
    x: x + 0.1, y: y + 2.1 * scale, z: z + 1.35 * scale, ry: rotation,
  });
  builder.add("stone", new THREE.BoxGeometry(0.35 * scale, 0.9 * scale, 0.45 * scale), {
    x: x + 0.1, y: y + 1.5 * scale, z: z + 1.5 * scale, ry: rotation,
  });
  builder.add("stoneDark", new THREE.BoxGeometry(1.0 * scale, 0.16 * scale, 0.2 * scale), {
    x: x + 0.1, y: y + 0.85 * scale, z: z + 1.35 * scale, ry: rotation,
  });
  // Eyes.
  for (const side of [-1, 1]) {
    builder.add("glowCyan", new THREE.BoxGeometry(0.23 * scale, 0.08 * scale, 0.05 * scale), {
      x: x + side * 0.47 * scale,
      y: y + 1.6 * scale,
      z: z + 1.37 * scale,
      ry: rotation,
    });
  }
  // Moss and a fallen crown.
  builder.add("leafDeep", new THREE.IcosahedronGeometry(1.25 * scale, 1), {
    x: x - 0.35 * scale, y: y + 2.5 * scale, z: z + 0.2, sx: 1.15, sy: 0.32, sz: 1.0,
  });
  for (let i = 0; i < 4; i++) {
    addVineCurtain(world, x + rand(-1.1, 1.1) * scale, z + 1.2 * scale, y + 2.2 * scale, rand(1.0, 2.5) * scale);
  }
}

export function buildVegetation(world) {
  const rng = makeRng(55231);
  world.rng = world.rng ?? rng;

  // ---- JUNGLE ----
  const junglePalms = [
    [2, -5, 9, 0.7], [9, -8, 12, 1.1], [17, -4.7, 8, -0.5], [24, -9.5, 13, 0.5],
    [30, -6.2, 9.5, 0.9], [38, -8.8, 12, -0.8], [47, -5.4, 8.5, 0.4], [55, -9, 12.5, 1.0],
    [61, -6.0, 9, -0.3], [-6, -7.4, 11, 0.2],
  ];
  for (const [x, z, h, lean] of junglePalms) {
    addPalm(world, { x, z, height: h, lean, scale: rand(0.85, 1.15), materialSet: Math.floor(rng() * 3) });
  }
  // Additional background palms.
  for (let x = -12; x < 64; x += rand(4, 8)) {
    addPalm(world, {
      x, z: rand(-19, -9), height: rand(9, 16), lean: rand(-1.2, 1.2), scale: rand(0.8, 1.3),
      materialSet: Math.floor(rng() * 3),
    });
  }
  // Hero broadleaf giants.
  addCanopyTree(world, { x: 5, z: -13, height: 15, spread: 7, scale: 1.2 });
  addCanopyTree(world, { x: 28, z: -15, height: 17, spread: 8, scale: 1.35 });
  addCanopyTree(world, { x: 51, z: -12, height: 13, spread: 6, scale: 1.1 });
  addCanopyTree(world, { x: 68, z: -16, height: 18, spread: 8, scale: 1.2 });
  addCanopyTree(world, { x: 73, z: -11, height: 11, spread: 4.4, scale: 0.9 });
  addCanopyTree(world, { x: 61, z: -16, height: 14, spread: 6, scale: 1.1 });

  // Bushes and ferns along the trail.
  for (let x = -4; x < 64; x += rand(1.7, 3.5)) {
    const z = rng() < 0.55 ? rand(-4.8, -2.3) : rand(2.7, 4.8);
    addFern(world, { x: x + rand(-1, 1), z, scale: rand(0.7, 1.35), batch: rng() < 0.4 ? "leafDeep" : "leafMid", height: rand(0.6, 1.15) });
  }
  for (let i = 0; i < 35; i++) {
    const x = rand(-5, 64);
    const z = rng() < 0.7 ? rand(-6.8, -2.2) : rand(2.4, 4.8);
    addBush(world, { x, z, scale: rand(0.55, 1.15), batch: rng() < 0.4 ? "leafWarm" : "leafMid", warm: true });
  }
  for (let i = 0; i < 70; i++) {
    addGrass(world, { x: rand(-5, 64), z: rng() < 0.5 ? rand(-4, -1.9) : rand(2.2, 4.8), scale: rand(0.7, 1.25) });
  }
  for (let i = 0; i < 14; i++) {
    addGlowFlowers(world, { x: rand(0, 64), z: rand(-4.5, -2.3), count: 3, color: rng() < 0.7 ? "cyan" : "warm" });
  }
  addStatueHead(world, { x: 47, z: -12, scale: 1.8, rotation: -0.35 });

  // Foreground framing leaves.
  for (let x = -4; x < 66; x += rand(9, 15)) {
    addFern(world, { x, z: rand(4.6, 5.8), scale: rand(1.4, 2.2), batch: "leafDark", height: 0.55 });
    addGrass(world, { x: x + rand(-2, 2), z: rand(4.2, 5.4), scale: rand(1.5, 2.2) });
  }
  addVineCurtain(world, 10, -6.5, 12, 5.5);
  addVineCurtain(world, 34, -6.0, 14, 7.2);
  addVineCurtain(world, 54, -5.8, 11, 5.0);
  addVineCurtain(world, 64.5, -7.5, 13, 4.5);

  // ---- TEMPLE ----
  const templePalms = [[69, -10, 12], [78, -16, 15], [97, -14, 13], [116, -11, 11], [122, -17, 16]];
  for (const [x, z, h] of templePalms) addPalm(world, { x, z, height: h, lean: rand(-0.5, 0.5), scale: rand(0.9, 1.2) });
  addCanopyTree(world, { x: 85, z: -17, height: 18, spread: 8, scale: 1.15 });
  addCanopyTree(world, { x: 109, z: -18, height: 20, spread: 9, scale: 1.2 });
  addCanopyTree(world, { x: 94, z: -14, height: 13, spread: 5, scale: 0.9 });

  for (let x = 67; x < 124; x += rand(2.4, 4.2)) {
    const z = rng() < 0.6 ? rand(-5.2, -2.5) : rand(2.7, 4.6);
    addFern(world, { x, z, scale: rand(0.65, 1.2), batch: rng() < 0.4 ? "leafDeep" : "leafMid" });
  }
  for (let i = 0; i < 25; i++) {
    addBush(world, { x: rand(67, 124), z: rand(-7, -2.4), scale: rand(0.5, 1), batch: "leafMid" });
  }
  for (let i = 0; i < 46; i++) addGrass(world, { x: rand(67, 124), z: rng() < 0.5 ? rand(-5, -1.9) : rand(2.5, 4.7) });
  for (let i = 0; i < 7; i++) addMushrooms(world, { x: rand(72, 122), z: rand(-4.6, -2.3), count: 4 });
  addGlowFlowers(world, { x: 88, z: -3.2, count: 9, color: "cyan" });
  addGlowFlowers(world, { x: 112, z: -3.4, count: 6, color: "warm" });
  addStatueHead(world, { x: 102, z: -13.5, scale: 2.25, rotation: 0.42 });
  addVineCurtain(world, 80, -5.2, 10, 5.8);
  addVineCurtain(world, 96, -4.8, 12, 6.5);
  addVineCurtain(world, 121, -5.0, 10, 4.5);
  addVineCurtain(world, 71, -12.0, 12, 7.5);

  // ---- FORTRESS ----
  const deadTrees = [[130, -7.5, 8], [138, -11, 10], [147, -8, 7], [153, -13, 9], [121, -9, 8.5]];
  for (const [x, z, h] of deadTrees) addCanopyTree(world, { x, z, height: h, spread: 3, scale: 0.9, dead: true });
  for (let i = 0; i < 12; i++) {
    addBush(world, { x: rand(128, 156), z: rand(-8, -2.4), scale: rand(0.4, 0.85), batch: "leafDeep" });
  }
  for (let i = 0; i < 28; i++) {
    addGrass(world, { x: rand(128, 156), z: rng() < 0.5 ? rand(-6, -2) : rand(2.4, 4.5), scale: rand(0.7, 1.15) });
  }
  for (let i = 0; i < 10; i++) {
    addFern(world, { x: rand(128, 155), z: rand(2.7, 4.3), scale: rand(0.6, 1), batch: "leafDark" });
  }
  addStatueHead(world, { x: 146, z: -14, scale: 2.1, rotation: 0.1 });

}
