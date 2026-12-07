import * as THREE from "three";
import { FLOOR_SEGMENTS, canvasTexture } from "./common.js";
import { rand } from "../utils.js";

function addGroundSegment(world, seg, index) {
  const { builder, materials, group } = world;
  const len = seg.x1 - seg.x0;
  const cx = (seg.x0 + seg.x1) * 0.5;
  const depth = 18;
  const geo = new THREE.PlaneGeometry(len, depth, Math.max(4, Math.floor(len / 2)), 9);
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, 0, -2);
  const pos = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let y = 0;
    if (z < -4.2) y = (Math.sin(x * 0.31 + z * 0.8) + Math.cos(x * 0.15 - z * 0.4)) * 0.075;
    else if (z > 3.5) y = -Math.abs(Math.sin(x * 0.5)) * 0.08;
    if (z < -2.8 || z > 3.0) y += (Math.random() - 0.5) * 0.035;
    pos.setY(i, y);
    const base = z < -2.5 ? 0.8 : z > 3.2 ? 0.62 : 0.9;
    const tint = index === 1 ? [0.92, 0.98, 0.83] : index === 2 ? [0.92, 0.86, 0.8] : [0.92, 1.0, 0.78];
    colors.push(base * tint[0], base * tint[1], base * tint[2]);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const material = materials.ground.clone();
  material.vertexColors = true;
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  group.add(mesh);

  // Worn track running through the middle of the playable strip.
  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(len, 3.1, Math.max(2, Math.floor(len / 4)), 2),
    materials.path
  );
  path.rotation.x = -Math.PI / 2;
  path.position.set(cx, 0.018, 0.5);
  path.receiveShadow = true;
  group.add(path);

  // Side rubble and pebbles.
  const count = Math.floor(len * 0.7);
  for (let i = 0; i < count; i++) {
    const x = seg.x0 + rand(0.5, len - 0.5);
    const z = Math.random() < 0.5 ? rand(-4.5, -1.8) : rand(2.2, 4.4);
    const s = rand(0.04, 0.23);
    builder.add("rock", new THREE.DodecahedronGeometry(s, 0), {
      x, y: s * 0.5, z,
      rx: rand(0, 3), ry: rand(0, 3), rz: rand(0, 3),
    });
  }
  world.floorMeshes ??= [];
  world.floorMeshes.push(mesh);
}

function addGap(world, gap, index) {
  const { builder, materials, group, rng } = world;
  const x0 = gap.x0;
  const x1 = gap.x1;
  const cx = (x0 + x1) * 0.5;

  // Cliff faces framing the pit.
  for (const side of [0, 1]) {
    const x = side === 0 ? x0 + 0.35 : x1 - 0.35;
    const geo = new THREE.BoxGeometry(0.9, 5.4, 18.2);
    const mesh = new THREE.Mesh(geo, materials.cliff);
    mesh.position.set(x, -2.65, -2);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    group.add(mesh);
    // broken debris around the lip
    for (let i = 0; i < 7; i++) {
      builder.add("rock", new THREE.DodecahedronGeometry(rand(0.2, 0.7), 0), {
        x: x + (side === 0 ? -1 : 1) * rand(0.1, 1.6),
        y: rand(-0.1, 0.2),
        z: rand(-5.5, 3.4),
        rx: rand(0, 3), ry: rand(0, 3), rz: rand(0, 3),
      });
    }
  }

  // Dark sacrificial depths beneath the water.
  const abyss = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 2, 17), new THREE.MeshBasicMaterial({ color: 0x020707 }));
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.set(cx, -3.4, -2);
  group.add(abyss);

  // Slow, glossy water.
  const mat = world.materials.waterFactory(0x082525, 0x28605b);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 1.3, 15, 3, 8), mat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(cx, -1.55, -2);
  group.add(water);
  world.waterMats.push(mat);

  // White foam line at the water's edge.
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0x98b5a3,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.3, 0.18), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(cx, -1.53, 2.15);
  group.add(foam);

  if (index === 0) {
    // Rope bridge, torn apart at the centre.
    for (const side of [0, 1]) {
      const x = side === 0 ? x0 - 0.35 : x1 + 0.35;
      builder.add("wood", new THREE.CylinderGeometry(0.13, 0.18, 2.8, 6), { x, y: 1.4, z: 1.1 });
      builder.add("wood", new THREE.CylinderGeometry(0.13, 0.18, 2.8, 6), { x, y: 1.4, z: -0.2 });
      builder.add("wood", new THREE.BoxGeometry(0.2, 0.16, 1.8), { x, y: 2.65, z: 0.45 });
      for (const z of [1.1, -0.2]) {
        const dir = side === 0 ? 1 : -1;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(x, 2.55, z),
          new THREE.Vector3(x + dir * 0.7, 1.9, z + rand(-0.15, 0.15)),
          new THREE.Vector3(x + dir * 1.25, 0.4, z + rand(-0.3, 0.3)),
          new THREE.Vector3(x + dir * 1.45, -0.9, z + rand(-0.4, 0.4)),
        ]);
        builder.add("rope", new THREE.TubeGeometry(curve, 18, 0.035, 4, false));
      }
    }
    for (let i = 0; i < 3; i++) {
      builder.add("wood", new THREE.BoxGeometry(rand(0.7, 1.2), 0.08, rand(0.28, 0.42)), {
        x: x0 + rand(-0.5, 1.3),
        y: -0.35 + i * 0.22,
        z: rand(-1.2, 1.4),
        rx: rand(-0.6, 0.6), ry: rand(-0.2, 0.2), rz: rand(-1.2, 0.3),
      });
    }
  } else {
    // Ancient stone bridge pillars, swallowed by the jungle.
    for (const side of [0, 1]) {
      const x = side === 0 ? x0 - 0.1 : x1 + 0.1;
      builder.add("stone", new THREE.BoxGeometry(1.25, 2.8, 2.0), { x, y: 1.15, z: 0.2, rz: rand(-0.02, 0.02) });
      builder.add("stone", new THREE.BoxGeometry(1.55, 0.25, 2.4), { x, y: 2.6, z: 0.2 });
      for (let i = 0; i < 3; i++) {
        builder.add("stone", new THREE.BoxGeometry(rand(0.7, 1.2), 0.14, rand(0.4, 0.7)), {
          x: x + (side === 0 ? -1 : 1) * rand(0, 1.2),
          y: rand(0.1, 0.35),
          z: rand(-0.7, 1.3),
          rz: rand(-1, 1),
        });
      }
    }
  }

  // A few glints of fireflies down in the chasm.
  const glowGeo = new THREE.SphereGeometry(0.035, 5, 4);
  for (let i = 0; i < 9; i++) {
    const mesh = new THREE.Mesh(glowGeo, i % 2 ? materials.cyanGlow : materials.amberGlow);
    mesh.position.set(cx + rand(-1.6, 1.6), rand(-1.1, 2), rand(-1.5, 1.4));
    group.add(mesh);
    world.glints ??= [];
    world.glints.push({ mesh, phase: rand(0, 8), base: mesh.position.clone() });
  }
}

export function buildTerrain(world) {
  const { builder, materials, group, rng } = world;
  FLOOR_SEGMENTS.forEach((seg, i) => addGroundSegment(world, seg, i));
  addGap(world, { x0: 64, x1: 68 }, 0);
  addGap(world, { x0: 124, x1: 128 }, 1);

  // Temple paving stones.
  for (let x = 69.5; x < 123; x += 2.25) {
    for (let row = 0; row < 2; row++) {
      const z = row === 0 ? -1.7 : 2.25;
      if (Math.random() < 0.2) continue;
      builder.add("stone", new THREE.BoxGeometry(rand(1.5, 2.0), 0.09, rand(0.8, 1.15)), {
        x: x + rand(-0.2, 0.2),
        y: 0.045,
        z: z + rand(-0.2, 0.2),
        rx: rand(-0.01, 0.01),
        ry: rand(-0.06, 0.06),
        rz: rand(-0.015, 0.015),
      });
    }
  }
  // Sunken central slabs.
  for (let i = 0; i < 9; i++) {
    builder.add("stoneDark", new THREE.BoxGeometry(rand(1.4, 2.2), 0.055, rand(0.6, 1.0)), {
      x: rand(82, 118),
      y: 0.03,
      z: rand(-0.3, 0.3),
      ry: rand(-0.18, 0.18),
    });
  }

  // Fortress deck plates.
  for (let x = 130; x < 196; x += 3.1) {
    if (Math.random() < 0.15) continue;
    builder.add("metalDark", new THREE.BoxGeometry(rand(2.3, 2.9), 0.06, rand(0.8, 1.4)), {
      x, y: 0.035, z: rand(-2.0, -1.0), ry: rand(-0.015, 0.015),
    });
  }
  // Hazard bands into the boss arena.
  const hazardCanvas = world.textures.hazard;
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardCanvas,
    roughness: 0.58,
    metalness: 0.32,
    color: 0xc7b27d,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  for (const [x, w] of [[161, 8], [168.5, 22]]) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.0), hazardMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, 0.028, 2.25);
    plane.receiveShadow = true;
    group.add(plane);
  }
  // Warning square under the boss.
  const arenaPlate = new THREE.Mesh(new THREE.PlaneGeometry(13, 7), hazardMat);
  arenaPlate.rotation.x = -Math.PI / 2;
  arenaPlate.position.set(179.2, 0.026, 1.5);
  arenaPlate.material = hazardMat.clone();
  arenaPlate.material.opacity = 0.42;
  arenaPlate.material.transparent = true;
  group.add(arenaPlate);

  // Edge rocks framing the playfield.
  for (let i = 0; i < 44; i++) {
    const x = rand(-4, 194);
    const z = Math.random() < 0.6 ? rand(-5.5, -2.1) : rand(3.0, 5.2);
    const s = rand(0.25, 1.1);
    builder.add("rock", new THREE.DodecahedronGeometry(s, 0), {
      x, y: s * 0.35, z,
      rx: rand(0, 3), ry: rand(0, 3), rz: rand(0, 3),
      sx: rand(0.8, 1.6), sy: rand(0.5, 1.0), sz: rand(0.8, 1.4),
    });
  }

  buildWaterfall(world);
  buildPools(world);
}

function buildPools(world) {
  const { materials, group } = world;
  const pools = [
    { x: 21, z: -5.2, w: 7, d: 3 },
    { x: 57, z: -6.0, w: 5, d: 2.2 },
    { x: 87, z: -4.8, w: 6, d: 2.5 },
    { x: 113, z: -5.6, w: 4.6, d: 2.0 },
    { x: 145, z: -4.0, w: 8, d: 2.4 },
  ];
  for (const pool of pools) {
    const mat = materials.waterFactory(0x0a2524, 0x2d5a51);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pool.w, pool.d, 4, 3), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pool.x, 0.028, pool.z);
    group.add(mesh);
    world.waterMats.push(mat);
  }
}

function buildWaterfall(world) {
  const { builder, materials, group, rng } = world;
  const fx = 41;
  const baseZ = -13;

  // Rock mass.
  for (let i = 0; i < 22; i++) {
    const s = rand(1.2, 4.4);
    builder.add("rock", new THREE.IcosahedronGeometry(s, 1), {
      x: fx + rand(-7, 7),
      y: rand(-0.5, 9 + (i < 8 ? 5 : 0)),
      z: baseZ + rand(-3.8, 1.6),
      rx: rand(0, 3.14), ry: rand(0, 3.14), rz: rand(0, 3.14),
      sx: rand(0.7, 1.4), sy: rand(0.6, 1.3), sz: rand(0.7, 1.3),
    });
  }
  // Cliff top lip.
  builder.add("rock", new THREE.DodecahedronGeometry(4.6, 1), {
    x: fx - 1.0, y: 12.0, z: baseZ - 1.2, sx: 1.4, sy: 0.7, sz: 1.1,
  });
  builder.add("stone", new THREE.BoxGeometry(3.8, 0.55, 2.0), { x: fx, y: 8.2, z: baseZ + 1.65 });

  // Two animated sheets of falling water.
  const wfMat = materials.waterfallFactory(0.0);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 15.8), wfMat);
  sheet.position.set(fx, 7.2, baseZ + 2.2);
  sheet.renderOrder = 3;
  group.add(sheet);
  const wfMat2 = materials.waterfallFactory(2.7);
  const sheet2 = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 13.0), wfMat2);
  sheet2.position.set(fx + 0.35, 6.3, baseZ + 2.45);
  sheet2.renderOrder = 4;
  group.add(sheet2);
  world.waterfallMats = [wfMat, wfMat2];

  // Foam ledge and basin.
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xd5fff2,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.8), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(fx, 0.09, baseZ + 5.5);
  group.add(foam);
  world.waterfallFoam = foam;
  const poolMat = materials.waterFactory(0x0c3332, 0x3d8271);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(12, 7.5, 6, 4), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(fx, 0.04, baseZ + 6.2);
  group.add(pool);
  world.waterMats.push(poolMat);

  const light = new THREE.PointLight(0x66e3cd, 12, 26, 2.0);
  light.position.set(fx, 3.0, baseZ + 4.5);
  group.add(light);
  world.waterfallLight = light;

  // Mist sprites at the base.
  world.mistSprites = [];
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.SpriteMaterial({
      map: world.textures.soft,
      color: 0xaad8c7,
      transparent: true,
      opacity: rand(0.06, 0.16),
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(fx + rand(-2.4, 2.4), rand(0.2, 2.4), baseZ + rand(4.4, 6.6));
    sprite.scale.set(rand(2, 5), rand(1.2, 3.0), 1);
    group.add(sprite);
    world.mistSprites.push({ sprite, phase: rand(0, Math.PI * 2), baseY: sprite.position.y });
  }

  // Giant roots and vines around the fall.
  for (let i = 0; i < 5; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx + rand(-5, 5), rand(6, 11), baseZ + 3.2),
      new THREE.Vector3(fx + rand(-7, 7), rand(4.5, 7), baseZ + 3.8),
      new THREE.Vector3(fx + rand(-9, 9), rand(1.5, 3.5), baseZ + 3.5),
    ]);
    builder.add("rope", new THREE.TubeGeometry(curve, 20, rand(0.03, 0.085), 4, false));
  }
}
