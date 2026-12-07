import * as THREE from "three";
import { ARENA, canvasTexture, makeTextTexture } from "./common.js";
import { rand } from "../utils.js";

function addSign(world, { x, y, z, w, h, text, sub = "", color = "#d6e2d7", opacity = 1, rotationY = 0 }) {
  const tex = canvasTexture(makeTextTexture(text, sub, color, 512, 150), { aniso: 4 });
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  mesh.renderOrder = 1;
  world.group.add(mesh);
  return mesh;
}

function addSandbagWall(world, x, z, length = 4, rows = 3, rotation = 0) {
  const { builder } = world;
  const rng = rand;
  for (let row = 0; row < rows; row++) {
    const count = Math.max(2, Math.floor(length / 0.75));
    for (let i = 0; i < count; i++) {
      const ox = (i - count / 2) * 0.72 + (row % 2 ? 0.32 : 0);
      const geo = new THREE.SphereGeometry(rand(0.3, 0.4), 7, 5);
      geo.scale(1.1, 0.55, 0.72);
      builder.add("sandbag", geo, {
        x: x + ox * Math.cos(rotation),
        y: 0.24 + row * 0.36,
        z: z + ox * Math.sin(rotation) + rand(-0.05, 0.05),
        ry: rand(-0.12, 0.12) + rotation,
        rz: rand(-0.06, 0.06),
      });
    }
  }
}

function addTorch(world, x, z, y = 2.3) {
  const { builder } = world;
  // Stone plinth + iron arm.
  builder.add("stoneDark", new THREE.BoxGeometry(0.55, 0.55, 0.55), { x, y: 0.25, z });
  builder.add("metalDark", new THREE.CylinderGeometry(0.06, 0.08, y, 6), { x, y: y * 0.5, z });
  builder.add("metalDark", new THREE.TorusGeometry(0.18, 0.035, 5, 10), { x, y: y + 0.1, z, rx: Math.PI / 2 });
  const flameTex = world.textures.flame;
  const flames = [];
  for (let i = 0; i < 2; i++) {
    const mat = new THREE.SpriteMaterial({
      map: flameTex,
      color: i === 0 ? 0xffac45 : 0xffe38a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const baseY = y + 0.28;
    sprite.position.set(x + rand(-0.03, 0.03), baseY, z + 0.04);
    sprite.scale.set(i === 0 ? 0.7 : 0.38, i === 0 ? 1.35 : 0.8, 1);
    sprite.renderOrder = 6;
    world.group.add(sprite);
    flames.push({ sprite, baseY, phase: rand(0, 20), scale: i === 0 ? 1.1 : 0.7 });
  }
  const light = new THREE.PointLight(0xff7c32, 10, 10, 2);
  light.position.set(x, y + 0.5, z + 0.5);
  world.group.add(light);
  world.torches.push({ x, y, z, flames, light, phase: rand(0, 20) });
}

function addSearchlight(world, { x, y, z, color = 0x9adfff, rotation = 0.5, speed = 0.3 }) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const beamGeo = new THREE.ConeGeometry(3.4, 22, 24, 1, true);
  beamGeo.translate(0, -11, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.045,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.rotation.z = rotation;
  group.add(beam);
  const source = new THREE.Sprite(new THREE.SpriteMaterial({
    map: world.textures.soft,
    color,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  source.scale.setScalar(1.2);
  group.add(source);
  // Physical head.
  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.34, 0.9, 9),
    world.materials.metalDark
  );
  housing.rotation.z = Math.PI / 2;
  housing.position.set(-0.2, 0, 0);
  group.add(housing);
  world.group.add(group);
  const light = new THREE.PointLight(color, 8, 16, 2);
  light.position.set(x, y, z);
  world.group.add(light);
  world.searchlights.push({ group, beam, beamMat, source, light, rotation, phase: rand(0, 10), speed, baseY: y });
}

function addTemple(world) {
  const { builder } = world;

  // Great ruined arch wall in the background.
  const wallX = 92;
  const wallZ = -12;
  builder.add("stoneDark", new THREE.BoxGeometry(22, 1.2, 5), { x: wallX, y: 0.4, z: wallZ });
  builder.add("stoneDark", new THREE.BoxGeometry(5.2, 8.5, 3.2), { x: wallX - 6.8, y: 3.9, z: wallZ });
  builder.add("stoneDark", new THREE.BoxGeometry(5.2, 8.5, 3.2), { x: wallX + 6.8, y: 3.9, z: wallZ });
  builder.add("stoneDark", new THREE.BoxGeometry(18.8, 2.3, 3.4), { x: wallX, y: 7.6, z: wallZ });
  builder.add("stone", new THREE.BoxGeometry(4.2, 7.4, 2.2), { x: wallX - 5.2, y: 3.8, z: wallZ + 1.8 });
  builder.add("stone", new THREE.BoxGeometry(4.2, 7.4, 2.2), { x: wallX + 5.2, y: 3.8, z: wallZ + 1.8 });
  builder.add("stone", new THREE.BoxGeometry(14.6, 2.1, 2.3), { x: wallX, y: 7.3, z: wallZ + 1.8 });
  builder.add("stoneDark", new THREE.BoxGeometry(7.4, 5.5, 0.6), { x: wallX, y: 3.1, z: wallZ + 2.0 });
  // Relief carvings and collapsed blocks.
  for (let i = 0; i < 4; i++) {
    builder.add("stoneDark", new THREE.TorusGeometry(0.9 + i * 0.2, 0.09, 5, 18, Math.PI * 1.4), {
      x: wallX, y: 2.5 + i * 0.75, z: wallZ + 2.33, rz: Math.PI * 0.25 + i * 0.1,
    });
  }
  for (let i = 0; i < 9; i++) {
    builder.add("stone", new THREE.BoxGeometry(rand(0.6, 2.2), rand(0.2, 0.6), rand(0.5, 1.3)), {
      x: wallX + rand(-11, 11),
      y: rand(0.15, 1.1),
      z: wallZ + rand(2.5, 5.0),
      rx: rand(-0.2, 0.2), ry: rand(-0.3, 0.3), rz: rand(-0.3, 0.3),
    });
  }
  // Steps.
  for (let i = 0; i < 3; i++) {
    builder.add("stoneDark", new THREE.BoxGeometry(8 - i * 1.1, 0.35, 1.0), {
      x: wallX, y: 0.18 + i * 0.34, z: wallZ + 4.4 + i * 0.9,
    });
  }

  // Side colonnade fragments.
  for (const x of [72, 80, 106, 116]) {
    builder.add("stoneDark", new THREE.CylinderGeometry(0.55, 0.75, 4.6 + rand(0, 2), 8), {
      x, y: 2.3, z: -8.5 + rand(-1, 1), rz: rand(-0.05, 0.05),
    });
    builder.add("stone", new THREE.BoxGeometry(1.6, 0.35, 1.6), { x, y: 0.2, z: -8.5 });
  }
  // Fallen drums.
  for (const [x, z, len] of [[75, -3.8, 3.4], [114, -3.2, 2.5], [83, 3.4, 2.2]]) {
    builder.add("stoneDark", new THREE.CylinderGeometry(0.48, 0.6, len, 8), {
      x, y: 0.58, z, rz: Math.PI / 2, ry: rand(-0.2, 0.2),
    });
    builder.add("stoneDark", new THREE.CylinderGeometry(0.65, 0.65, 0.22, 8), { x: x + len * 0.5, y: 0.58, z, rz: Math.PI / 2 });
  }

  // Suspended root canopy over the arch.
  for (let i = 0; i < 3; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(72 + i * 12, 12, -10 + i),
      new THREE.Vector3(75 + i * 12, 8.5, -8.5 + i),
      new THREE.Vector3(78 + i * 12, 5.5, -7.8 + i),
    ]);
    builder.add("leafDark", new THREE.TubeGeometry(curve, 16, 0.08, 4, false));
  }

  for (const x of [72, 91, 116]) addTorch(world, x, -2.05, 2.15);
}

function addOutpost(world) {
  const { builder } = world;
  const x = 33.5;
  const z = -7;
  // Watchtower legs.
  for (const dx of [-1.35, 1.35]) {
    for (const dz of [-1.1, 1.1]) {
      builder.add("metalDark", new THREE.CylinderGeometry(0.09, 0.12, 6.2, 5), {
        x: x + dx, y: 3.1, z: z + dz,
        rz: dx * 0.035,
      });
    }
  }
  for (let i = 0; i < 3; i++) {
    builder.add("metalDark", new THREE.BoxGeometry(3.0, 0.09, 0.09), {
      x, y: 1.2 + i * 1.65, z: z + 1.1, rz: 0.16 * (i % 2 ? 1 : -1),
    });
    builder.add("metalDark", new THREE.BoxGeometry(0.09, 0.09, 2.4), {
      x: x - 1.35, y: 1.2 + i * 1.65, z, rx: 0.2,
    });
  }
  builder.add("wood", new THREE.BoxGeometry(3.6, 0.2, 3.1), { x, y: 6.0, z });
  builder.add("metalDark", new THREE.BoxGeometry(3.4, 0.55, 2.9), { x, y: 6.35, z });
  for (let i = 0; i < 7; i++) {
    builder.add("metalDark", new THREE.BoxGeometry(0.05, 0.8, 0.05), {
      x: x - 1.7 + i * 0.56, y: 6.85, z: z + 1.48,
    });
  }
  builder.add("metalRust", new THREE.BoxGeometry(4.1, 0.12, 3.4), { x, y: 7.35, z, rz: 0.02 });
  // Ladder.
  for (const zz of [-0.25, 0.25]) {
    builder.add("metalDark", new THREE.BoxGeometry(0.06, 5.8, 0.06), { x: x - 2.0, y: 2.9, z: z + zz });
  }
  for (let i = 0; i < 11; i++) {
    builder.add("metalDark", new THREE.BoxGeometry(0.06, 0.045, 0.55), { x: x - 2.0, y: 0.5 + i * 0.5, z });
  }
  // Radio mast and tarp.
  builder.add("metal", new THREE.CylinderGeometry(0.035, 0.05, 3.2, 4), { x: x + 1.2, y: 8.9, z: z - 0.8 });
  builder.add("rust", new THREE.BoxGeometry(2.5, 0.08, 1.7), { x: x + 0.2, y: 7.8, z: z + 0.8, rz: 0.14 });
  builder.add("leafDark", new THREE.BoxGeometry(3.1, 0.05, 2.2), { x: x + 0.2, y: 7.72, z: z + 0.75, rz: 0.14 });
  // Sandbags and crates around the base.
  addSandbagWall(world, 30.5, -3.6, 4.4, 3, 0.08);
  addSandbagWall(world, 37.2, -5.2, 2.3, 2, -0.2);
  builder.add("wood", new THREE.BoxGeometry(1.1, 0.8, 1.0), { x: 35.1, y: 0.4, z: -4.4, ry: 0.22 });
  builder.add("wood", new THREE.BoxGeometry(1.0, 0.7, 0.9), { x: 36.1, y: 0.35, z: -3.6, ry: -0.14 });
  builder.add("metalDark", new THREE.CylinderGeometry(0.05, 0.05, 4.6, 4), { x: 37.5, y: 2.3, z: -4.5 });
  builder.add("redGlow", new THREE.SphereGeometry(0.06, 6, 5), { x: 37.5, y: 4.65, z: -4.5 });
}

function addFortress(world) {
  const { builder } = world;
  // Concrete containment walls.
  builder.add("metalDark", new THREE.BoxGeometry(27, 4.2, 2.2), { x: 142, y: 2.1, z: -8.5 });
  builder.add("rust", new THREE.BoxGeometry(29, 0.42, 2.5), { x: 142, y: 4.35, z: -8.4 });
  for (const x of [130, 142, 154]) {
    builder.add("metal", new THREE.BoxGeometry(1.0, 5.8, 1.4), { x, y: 2.9, z: -7.7 });
    builder.add("redGlow", new THREE.BoxGeometry(0.08, 2.6, 0.05), { x: x + 0.1, y: 3.1, z: -7.0 });
  }
  // Bunker slit and door.
  builder.add("metalDark", new THREE.BoxGeometry(5.4, 1.7, 0.2), { x: 138, y: 2.9, z: -7.35 });
  builder.add("black", new THREE.PlaneGeometry(5.0, 1.35), { x: 138, y: 2.9, z: -7.23 });
  builder.add("metal", new THREE.BoxGeometry(2.0, 3.0, 0.18), { x: 147, y: 1.5, z: -7.3 });
  builder.add("hazard", new THREE.PlaneGeometry(2.2, 0.22), { x: 147, y: 3.1, z: -7.18 });
  // Guard tower / searchlight tower.
  for (const dx of [-1.6, 1.6]) {
    for (const dz of [-1.1, 1.1]) {
      builder.add("metal", new THREE.CylinderGeometry(0.1, 0.16, 8.3, 5), { x: 134 + dx, y: 4.15, z: -10 + dz });
    }
  }
  builder.add("metalDark", new THREE.BoxGeometry(4.0, 0.35, 3.0), { x: 134, y: 8.1, z: -10 });
  for (let i = 0; i < 6; i++) {
    builder.add("metal", new THREE.BoxGeometry(0.06, 1.0, 0.06), { x: 132.2 + i * 0.72, y: 8.75, z: -8.6 });
  }
  builder.add("metalDark", new THREE.BoxGeometry(4.2, 0.18, 3.2), { x: 134, y: 9.3, z: -10 });
  // Second watch tower silhouette.
  builder.add("metal", new THREE.BoxGeometry(1.5, 11, 1.5), { x: 152, y: 5.5, z: -11 });
  builder.add("metalDark", new THREE.BoxGeometry(4.2, 0.3, 3.2), { x: 152, y: 11.2, z: -11 });
  builder.add("metal", new THREE.BoxGeometry(0.12, 3.2, 0.12), { x: 151, y: 12.7, z: -11 });
  builder.add("redGlow", new THREE.SphereGeometry(0.09, 6, 5), { x: 151, y: 14.3, z: -11 });
  // Wrecked APC.
  builder.add("rust", new THREE.BoxGeometry(3.3, 1.15, 1.8), { x: 143.5, y: 0.85, z: -4.9, ry: -0.16 });
  builder.add("metalDark", new THREE.BoxGeometry(2.3, 0.6, 1.65), { x: 143.8, y: 1.55, z: -4.85, ry: -0.16 });
  builder.add("black", new THREE.CylinderGeometry(0.44, 0.44, 0.32, 10), { x: 142.4, y: 0.5, z: -4.0, rz: Math.PI / 2 });
  builder.add("black", new THREE.CylinderGeometry(0.44, 0.44, 0.32, 10), { x: 145.0, y: 0.5, z: -4.0, rz: Math.PI / 2 });
  builder.add("metal", new THREE.CylinderGeometry(0.06, 0.09, 2.5, 5), { x: 145.7, y: 2.7, z: -4.9, rz: -0.25 });
  // Pipes and cables along the wall.
  for (let i = 0; i < 3; i++) {
    builder.add("rust", new THREE.CylinderGeometry(0.12 - i * 0.02, 0.12, 20, 8), { x: 142, y: 4.8 + i * 0.35, z: -8.2, rz: Math.PI / 2 });
  }
  // Sandbags.
  addSandbagWall(world, 136.5, -3.0, 4.4, 3, 0);
  addSandbagWall(world, 149, -5.0, 2.8, 2, 0.2);
  // Barricade near the arena.
  builder.add("metal", new THREE.BoxGeometry(2.4, 1.15, 0.6), { x: 155.4, y: 0.58, z: 2.15, rz: -0.04 });
  builder.add("hazard", new THREE.PlaneGeometry(2.3, 0.38), { x: 155.4, y: 0.58, z: 1.82 });
  addSign(world, { x: 140, y: 3.5, z: -7.25, w: 4.8, h: 1.1, text: "SECTOR 09", sub: "RESTRICTED", color: "#d7b56a" });

  // Razor wire silhouettes.
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1d1a, transparent: true, opacity: 0.85 });
  for (let row = 0; row < 3; row++) {
    const points = [];
    for (let x = 128; x < 156; x += 0.18) {
      points.push(new THREE.Vector3(x, 1.0 + row * 0.5 + Math.sin(x * 7.2) * 0.06, -2.4));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), wireMat);
    world.group.add(line);
  }
  for (let x = 128; x < 156; x += 1.8) {
    builder.add("metalDark", new THREE.BoxGeometry(0.1, 2.3, 0.1), { x, y: 1.15, z: -2.4 });
  }

  addSearchlight(world, { x: 134, y: 8.55, z: -9.6, color: 0xa6e4e1, rotation: 0.75, speed: 0.23 });
  addSearchlight(world, { x: 152, y: 11.4, z: -10.6, color: 0xff6655, rotation: 0.52, speed: 0.17 });
}

function addArena(world) {
  const { builder } = world;
  const arenaCenter = 177;
  // Massive hangar backdrop.
  builder.add("metalDark", new THREE.BoxGeometry(54, 19, 2.5), { x: arenaCenter, y: 8.7, z: -15.5 });
  builder.add("rust", new THREE.BoxGeometry(54, 0.7, 3.0), { x: arenaCenter, y: 16.9, z: -15.2 });
  for (let i = 0; i < 8; i++) {
    const x = 153 + i * 6.6;
    builder.add("metal", new THREE.BoxGeometry(1.25, 15.8, 2.2), { x, y: 7.8, z: -13.9 });
    builder.add("redGlow", new THREE.BoxGeometry(0.1, 10.8, 0.08), { x: x + 0.35, y: 7.4, z: -12.75 });
    builder.add("metalDark", new THREE.BoxGeometry(0.25, 10.6, 0.12), { x: x + 0.69, y: 7.4, z: -12.8 });
  }
  // Giant sealed gate behind the boss.
  builder.add("metal", new THREE.BoxGeometry(24, 13.8, 1.6), { x: 180.5, y: 6.9, z: -11.9 });
  for (let i = 0; i < 10; i++) {
    builder.add("metalDark", new THREE.BoxGeometry(1.55, 12.8, 0.34), { x: 170 + i * 2.34, y: 6.7, z: -10.95 });
  }
  builder.add("rust", new THREE.BoxGeometry(25.8, 0.65, 1.8), { x: 180.5, y: 13.8, z: -11.8 });
  builder.add("hazard", new THREE.PlaneGeometry(24.2, 0.7), { x: 180.5, y: 13.2, z: -10.84 });
  builder.add("redGlow", new THREE.BoxGeometry(23.0, 0.09, 0.1), { x: 180.5, y: 0.8, z: -10.84 });
  // Huge gate frame.
  builder.add("metalDark", new THREE.BoxGeometry(3.2, 15.0, 3.0), { x: 155.5, y: 7.4, z: -10.5 });
  builder.add("metalDark", new THREE.BoxGeometry(3.2, 15.0, 3.0), { x: 192.5, y: 7.4, z: -10.5 });
  builder.add("metalDark", new THREE.BoxGeometry(40.0, 2.1, 3.0), { x: 174, y: 15.0, z: -10.5 });
  // Catwalk.
  builder.add("metalDark", new THREE.BoxGeometry(48, 0.35, 3.0), { x: 177, y: 7.7, z: -8.8 });
  for (let x = 154; x < 202; x += 1.8) {
    builder.add("metal", new THREE.BoxGeometry(0.05, 1.15, 0.05), { x, y: 8.4, z: -7.45 });
  }
  builder.add("metal", new THREE.BoxGeometry(48, 0.07, 0.07), { x: 177, y: 9.0, z: -7.45 });
  builder.add("metal", new THREE.BoxGeometry(48, 0.06, 0.06), { x: 177, y: 8.35, z: -7.45 });
  // Cables and pipes.
  for (let i = 0; i < 4; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(154 + i * 12, 16, -9.5),
      new THREE.Vector3(157 + i * 12, 11.5, -8.2),
      new THREE.Vector3(161 + i * 12, 9.0, -7.4),
      new THREE.Vector3(166 + i * 12, 7.6, -8.2),
    ]);
    builder.add("rust", new THREE.TubeGeometry(curve, 22, 0.06, 4, false));
  }
  // Arena dais / technological ring.
  builder.add("metalDark", new THREE.CylinderGeometry(6.2, 6.8, 0.24, 32), { x: 180.5, y: 0.11, z: -2.1 });
  builder.add("rust", new THREE.TorusGeometry(5.9, 0.15, 7, 40), { x: 180.5, y: 0.3, z: -2.1, rx: Math.PI / 2 });
  builder.add("redGlow", new THREE.TorusGeometry(4.5, 0.045, 5, 40), { x: 180.5, y: 0.33, z: -2.1, rx: Math.PI / 2 });
  // Pylons around the arena.
  for (const x of [159.5, 197.5]) {
    builder.add("metal", new THREE.CylinderGeometry(0.72, 1.0, 13.5, 8), { x, y: 6.75, z: -7.2 });
    builder.add("rust", new THREE.TorusGeometry(1.0, 0.12, 6, 16), { x, y: 11.8, z: -7.2, rx: Math.PI / 2 });
    builder.add("redGlow", new THREE.CylinderGeometry(0.08, 0.08, 5.0, 8), { x, y: 11.0, z: -6.2 });
  }

  // Animated exhaust fan on the left.
  const fanGroup = new THREE.Group();
  fanGroup.position.set(164.5, 6.2, -9.4);
  const fanCasing = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.25, 8, 40), world.materials.metalDark);
  fanGroup.add(fanCasing);
  const blades = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.08), world.materials.metal);
    blade.position.x = Math.cos((i / 6) * Math.PI * 2) * 1.2;
    blade.position.y = Math.sin((i / 6) * Math.PI * 2) * 1.2;
    blade.rotation.z = (i / 6) * Math.PI * 2 + 0.35;
    blades.add(blade);
  }
  fanGroup.add(blades);
  world.fan = blades;
  world.group.add(fanGroup);

  // Emergency beacons.
  world.emergencyLights = [];
  for (const x of [158, 177, 195]) {
    const light = new THREE.PointLight(0xff2638, 5, 22, 2);
    light.position.set(x, 10.3, -6.2);
    world.group.add(light);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: world.textures.soft,
      color: 0xff3540,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    sprite.position.set(x, 10.3, -6.0);
    sprite.scale.setScalar(2.6);
    world.group.add(sprite);
    world.emergencyLights.push({ light, sprite, phase: rand(0, 6) });
  }

  addSign(world, { x: 177, y: 11.2, z: -10.6, w: 12, h: 2.2, text: "TYRANT BAY", sub: "OBSIDIAN / SECTION 07", color: "#e2c28a" });
  addSign(world, { x: 146, y: 5.2, z: -7.2, w: 3.4, h: 0.9, text: "09", sub: "BLACKSITE", color: "#d8b56b" });

  // Debris and spent casings around the dais.
  for (let i = 0; i < 26; i++) {
    builder.add("metalDark", new THREE.BoxGeometry(rand(0.1, 0.5), rand(0.03, 0.2), rand(0.1, 0.4)), {
      x: rand(163, 194),
      y: 0.06,
      z: rand(-3.5, 2.2),
      rx: rand(-0.1, 0.1), ry: rand(0, 6.28), rz: rand(-0.1, 0.1),
    });
  }

  // Breathable arena fog.
  for (let i = 0; i < 4; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: world.textures.smoke,
      color: 0x5c3e35,
      transparent: true,
      opacity: rand(0.04, 0.09),
      depthWrite: false,
    }));
    sprite.position.set(rand(158, 196), rand(0.5, 2.5), rand(-5, 2));
    sprite.scale.set(rand(8, 16), rand(3, 5), 1);
    world.group.add(sprite);
    world.arenaFog ??= [];
    world.arenaFog.push({ sprite, phase: rand(0, 9) });
  }
}

export function buildStructures(world) {
  world.torches = [];
  world.searchlights = [];
  addOutpost(world);
  addTemple(world);
  addFortress(world);
  addArena(world);
}
