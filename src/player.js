import * as THREE from "three";
import { clamp, damp, rand } from "./utils.js";

const TAU = Math.PI * 2;

export const WEAPONS = {
  rifle: {
    id: "rifle",
    index: "01",
    en: "VULCAN RIFLE",
    name: "MK-II 突击步枪",
    stat: "RPM 600 / DMG 14",
    interval: 0.1,
    damage: 14,
    speed: 52,
    count: 1,
    spread: 0.018,
    life: 1.2,
    size: 1,
    color: 0x9cecff,
    core: 0xeaffff,
    glyph: "rifle",
    kick: 0.34,
  },
  spread: {
    id: "spread",
    index: "02",
    en: "SPREAD CANNON",
    name: "M-42 散射炮",
    stat: "RPM 190 / DMG 9×5",
    interval: 0.31,
    damage: 9,
    speed: 37,
    count: 5,
    spread: 0.19,
    life: 0.95,
    size: 1.2,
    color: 0xffbc5c,
    core: 0xfff1b4,
    glyph: "spread",
    kick: 0.8,
  },
  laser: {
    id: "laser",
    index: "03",
    en: "ION LANCE",
    name: "LX-9 离子长枪",
    stat: "RPM 176 / DMG 36",
    interval: 0.34,
    damage: 36,
    speed: 82,
    count: 1,
    spread: 0.004,
    life: 0.82,
    size: 1.4,
    color: 0x65f4ff,
    core: 0xffffff,
    pierce: 3,
    glyph: "laser",
    kick: 0.45,
  },
  flame: {
    id: "flame",
    index: "04",
    en: "PURGE FLAMER",
    name: "C-7 净化喷火器",
    stat: "RPM 1200 / CQC",
    interval: 0.047,
    damage: 5.5,
    speed: 22,
    count: 1,
    spread: 0.17,
    life: 0.34,
    size: 1.8,
    color: 0xff7436,
    core: 0xffe28a,
    glyph: "flame",
    kick: 0.12,
  },
};

function makeMaterial(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0.08,
    flatShading: options.flatShading ?? false,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 1,
    side: options.side ?? THREE.FrontSide,
  });
}

function addMesh(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildModel(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const body = new THREE.Group();
  body.rotation.y = -0.16;
  root.add(body);

  const mats = {
    suit: makeMaterial(0x2d4234, { roughness: 0.86 }),
    suitLight: makeMaterial(0x415746, { roughness: 0.8 }),
    armor: makeMaterial(0x202a24, { roughness: 0.48, metalness: 0.35 }),
    webbing: makeMaterial(0x25231a, { roughness: 0.94 }),
    leather: makeMaterial(0x31251b, { roughness: 0.8 }),
    skin: makeMaterial(0x9b6e4d, { roughness: 0.82 }),
    darkSkin: makeMaterial(0x724e36, { roughness: 0.86 }),
    red: makeMaterial(0xa4322c, { roughness: 0.9 }),
    redDark: makeMaterial(0x64201f, { roughness: 0.9 }),
    metal: makeMaterial(0x424d4c, { roughness: 0.32, metalness: 0.76 }),
    metalDark: makeMaterial(0x161e1e, { roughness: 0.38, metalness: 0.6 }),
    gold: makeMaterial(0xbc8c4a, { roughness: 0.3, metalness: 0.8 }),
    visor: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8cfff3).multiplyScalar(2.2), toneMapped: false }),
    lens: makeMaterial(0x0b1717, { roughness: 0.14, metalness: 0.5, emissive: 0x1a6e69, emissiveIntensity: 0.8 }),
  };

  // Hips and belt.
  const hipsMesh = addMesh(body, new THREE.CapsuleGeometry(0.2, 0.12, 5, 10), mats.suit, [0, 0.95, 0], [0, 0, 0], [1, 0.8, 1.22]);
  addMesh(body, new THREE.BoxGeometry(0.28, 0.1, 0.5), mats.webbing, [0, 0.99, 0]);
  addMesh(body, new THREE.BoxGeometry(0.13, 0.16, 0.13), mats.leather, [-0.03, 0.94, 0.3]);
  addMesh(body, new THREE.BoxGeometry(0.13, 0.16, 0.13), mats.leather, [-0.03, 0.94, -0.3]);
  addMesh(body, new THREE.CylinderGeometry(0.035, 0.035, 0.09, 6), mats.gold, [0.1, 0.98, 0.27], [0, 0, 0]);

  // Torso group.
  const torso = new THREE.Group();
  torso.position.set(0, 1.06, 0);
  body.add(torso);
  addMesh(torso, new THREE.CapsuleGeometry(0.22, 0.35, 6, 12), mats.suit, [0, 0.24, 0], [0, 0, 0], [0.8, 1, 1.25]);
  addMesh(torso, new THREE.BoxGeometry(0.24, 0.35, 0.46), mats.armor, [0.08, 0.29, 0], [0, 0, -0.03], [0.86, 1, 1]);
  addMesh(torso, new THREE.BoxGeometry(0.18, 0.17, 0.1), mats.armor, [0.18, 0.31, 0.22], [0, 0.1, 0]);
  addMesh(torso, new THREE.BoxGeometry(0.18, 0.17, 0.1), mats.armor, [0.18, 0.31, -0.22], [0, -0.1, 0]);
  // Chest rig.
  for (let i = 0; i < 3; i++) {
    addMesh(torso, new THREE.BoxGeometry(0.09, 0.11, 0.12), mats.webbing, [0.21, 0.15 + i * 0.11, 0.05]);
  }
  addMesh(torso, new THREE.BoxGeometry(0.06, 0.5, 0.06), mats.webbing, [0.11, 0.26, 0.24], [0.36, 0, 0]);
  addMesh(torso, new THREE.BoxGeometry(0.06, 0.5, 0.06), mats.webbing, [0.11, 0.26, -0.24], [-0.36, 0, 0]);
  // Shoulder plates.
  addMesh(torso, new THREE.SphereGeometry(0.13, 8, 6), mats.armor, [0, 0.48, 0.25], [0, 0, Math.PI / 2], [1.2, 0.8, 1]);
  addMesh(torso, new THREE.SphereGeometry(0.13, 8, 6), mats.armor, [0, 0.48, -0.25], [0, 0, Math.PI / 2], [1.2, 0.8, 1]);
  // Collar and scarf.
  addMesh(torso, new THREE.TorusGeometry(0.16, 0.045, 5, 16), mats.redDark, [0.02, 0.49, 0], [0, 0, 0], [1, 1, 1.2]);
  // Backpack.
  addMesh(torso, new THREE.BoxGeometry(0.22, 0.4, 0.36), mats.webbing, [-0.2, 0.26, 0], [0, 0, 0.06]);
  addMesh(torso, new THREE.CylinderGeometry(0.08, 0.08, 0.3, 8), mats.metalDark, [-0.33, 0.24, 0.12], [Math.PI / 2, 0, 0]);
  addMesh(torso, new THREE.CylinderGeometry(0.035, 0.025, 0.55, 5), mats.metal, [-0.25, 0.64, -0.1], [0.08, 0, -0.05]);
  addMesh(torso, new THREE.SphereGeometry(0.035, 5, 4), mats.red, [-0.27, 0.91, -0.1]);
  // Sidearm holster.
  addMesh(torso, new THREE.BoxGeometry(0.12, 0.24, 0.09), mats.leather, [-0.03, 0.04, 0.29], [0, 0, 0.16]);

  // Head.
  const head = new THREE.Group();
  head.position.set(0.015, 1.69, 0);
  body.add(head);
  addMesh(head, new THREE.CylinderGeometry(0.07, 0.09, 0.12, 8), mats.darkSkin, [0, -0.1, 0]);
  addMesh(head, new THREE.SphereGeometry(0.155, 14, 12), mats.skin, [0.015, 0.02, 0], [0, 0, 0], [0.92, 1.05, 0.92]);
  addMesh(head, new THREE.BoxGeometry(0.08, 0.06, 0.025), mats.darkSkin, [0.155, 0.025, 0.035], [0, 0, 0.1]);
  addMesh(head, new THREE.BoxGeometry(0.055, 0.13, 0.18), mats.darkSkin, [0.11, -0.06, 0.0], [0, 0, 0]);
  // Jaw wrap.
  addMesh(head, new THREE.BoxGeometry(0.16, 0.12, 0.24), mats.webbing, [0.07, -0.07, 0], [0, 0, -0.05]);
  // Goggles / visor.
  addMesh(head, new THREE.CylinderGeometry(0.162, 0.162, 0.07, 14, 1, true, -1.2, 2.4), mats.metalDark, [0.005, 0.06, 0], [0, 0, Math.PI / 2]);
  addMesh(head, new THREE.BoxGeometry(0.035, 0.055, 0.18), mats.visor, [0.15, 0.06, 0.025]);
  addMesh(head, new THREE.TorusGeometry(0.155, 0.018, 4, 18, Math.PI * 1.2), mats.redDark, [0, 0.05, 0], [0, Math.PI / 2, 0.3]);
  // Helmet shell.
  addMesh(head, new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.armor, [0.005, 0.07, 0], [0, 0, 0], [1.02, 0.95, 1.02]);
  addMesh(head, new THREE.BoxGeometry(0.36, 0.035, 0.3), mats.armor, [-0.03, 0.14, 0], [0, 0, -0.16]);
  addMesh(head, new THREE.BoxGeometry(0.1, 0.06, 0.08), mats.metalDark, [0.02, 0.16, 0.12]);
  addMesh(head, new THREE.SphereGeometry(0.022, 5, 4), mats.red, [0.03, 0.18, 0.14]);
  // Ear piece.
  addMesh(head, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), mats.metalDark, [0, 0.02, 0.16], [Math.PI / 2, 0, 0]);
  addMesh(head, new THREE.TorusGeometry(0.025, 0.008, 4, 10), mats.gold, [0, 0.02, 0.176], [Math.PI / 2, 0, 0]);

  // Bandana tails.
  const scarfTails = [];
  for (let i = 0; i < 2; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(-0.08, 1.71 - i * 0.06, i === 0 ? 0.07 : -0.06);
    const geo = new THREE.PlaneGeometry(0.52, 0.09, 6, 1);
    const pm = new THREE.MeshStandardMaterial({
      color: i === 0 ? 0xa5322d : 0x7c2522,
      side: THREE.DoubleSide,
      roughness: 0.9,
    });
    const mesh = new THREE.Mesh(geo, pm);
    mesh.position.x = -0.26;
    mesh.rotation.x = i === 0 ? 0.2 : -0.1;
    mesh.castShadow = true;
    pivot.add(mesh);
    body.add(pivot);
    scarfTails.push({ pivot, mesh, phase: i * 1.7 });
  }

  // Legs.
  const legs = [];
  for (let side = 0; side < 2; side++) {
    const isBack = side === 1;
    const legPivot = new THREE.Group();
    legPivot.position.set(-0.015, 0.93, isBack ? -0.12 : 0.12);
    body.add(legPivot);
    addMesh(legPivot, new THREE.CapsuleGeometry(0.105, 0.25, 5, 8), mats.suit, [0, -0.2, 0], [0, 0, 0], [1, 1, 0.95]);
    addMesh(legPivot, new THREE.BoxGeometry(0.16, 0.19, 0.18), mats.suitLight, [0.015, -0.17, 0]);
    // Knee / shin.
    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    legPivot.add(knee);
    addMesh(knee, new THREE.SphereGeometry(0.1, 8, 6), mats.armor, [0.035, 0.02, 0]);
    addMesh(knee, new THREE.CapsuleGeometry(0.08, 0.26, 5, 8), mats.suit, [0, -0.2, 0], [0, 0, 0], [1, 1, 0.9]);
    addMesh(knee, new THREE.BoxGeometry(0.1, 0.16, 0.03), mats.webbing, [0.085, -0.12, 0]);
    const foot = new THREE.Group();
    foot.position.set(0, -0.42, 0);
    knee.add(foot);
    addMesh(foot, new THREE.BoxGeometry(0.3, 0.13, 0.17), mats.leather, [0.07, -0.03, 0]);
    addMesh(foot, new THREE.BoxGeometry(0.11, 0.15, 0.18), mats.armor, [-0.02, -0.015, 0]);
    addMesh(foot, new THREE.BoxGeometry(0.34, 0.035, 0.18), mats.metalDark, [0.075, -0.09, 0]);
    for (let i = 0; i < 3; i++) {
      addMesh(foot, new THREE.BoxGeometry(0.035, 0.02, 0.14), mats.metal, [0.16 + i * 0.035, -0.045, 0]);
    }
    legs.push({ legPivot, knee, foot, isBack });
  }

  // Gun arm assembly. Everything pivots from the right shoulder.
  const gunArm = new THREE.Group();
  gunArm.position.set(0.03, 0.44, 0.04);
  torso.add(gunArm);
  // Rear arm.
  addMesh(gunArm, new THREE.CapsuleGeometry(0.07, 0.2, 4, 8), mats.suit, [0.14, -0.02, -0.24], [0, 0, Math.PI / 2]);
  addMesh(gunArm, new THREE.CapsuleGeometry(0.06, 0.19, 4, 8), mats.skin, [0.32, -0.08, -0.16], [0.2, 0, Math.PI / 2 + 0.1]);
  // Front arm.
  addMesh(gunArm, new THREE.SphereGeometry(0.105, 8, 6), mats.armor, [0.03, 0.02, 0.27]);
  addMesh(gunArm, new THREE.CapsuleGeometry(0.075, 0.22, 4, 8), mats.suit, [0.16, -0.01, 0.25], [0, 0, Math.PI / 2 - 0.06]);
  addMesh(gunArm, new THREE.CapsuleGeometry(0.062, 0.18, 4, 8), mats.skin, [0.34, -0.03, 0.18], [-0.1, 0, Math.PI / 2 + 0.22]);
  // Gloves.
  addMesh(gunArm, new THREE.BoxGeometry(0.13, 0.1, 0.11), mats.webbing, [0.48, -0.06, 0.12], [0, 0.2, 0]);
  addMesh(gunArm, new THREE.BoxGeometry(0.12, 0.1, 0.11), mats.webbing, [0.3, -0.1, -0.12], [0, 0.2, 0]);

  // Weapon.
  const gun = new THREE.Group();
  gun.position.set(0.39, -0.065, 0.02);
  gunArm.add(gun);
  addMesh(gun, new THREE.BoxGeometry(0.48, 0.16, 0.13), mats.metalDark, [0.24, 0, 0]);
  addMesh(gun, new THREE.BoxGeometry(0.3, 0.1, 0.11), mats.metal, [0.13, 0.04, 0]);
  addMesh(gun, new THREE.BoxGeometry(0.16, 0.13, 0.09), mats.armor, [-0.16, 0.01, 0]);
  addMesh(gun, new THREE.BoxGeometry(0.14, 0.2, 0.07), mats.webbing, [0.16, -0.15, 0], [0, 0, -0.25]);
  addMesh(gun, new THREE.CylinderGeometry(0.026, 0.033, 0.45, 7), mats.metal, [0.64, 0.01, 0], [0, 0, Math.PI / 2]);
  addMesh(gun, new THREE.CylinderGeometry(0.04, 0.04, 0.12, 7), mats.metalDark, [0.84, 0.01, 0], [0, 0, Math.PI / 2]);
  addMesh(gun, new THREE.BoxGeometry(0.18, 0.06, 0.06), mats.metalDark, [0.43, 0.11, 0]);
  addMesh(gun, new THREE.BoxGeometry(0.07, 0.024, 0.05), mats.visor, [0.4, 0.14, 0.035]);
  addMesh(gun, new THREE.BoxGeometry(0.16, 0.035, 0.08), mats.armor, [0.61, 0.075, 0]);
  addMesh(gun, new THREE.BoxGeometry(0.03, 0.02, 0.025), mats.gold, [0.52, 0.095, 0]);
  addMesh(gun, new THREE.BoxGeometry(0.2, 0.03, 0.07), mats.metal, [0.35, -0.105, 0]);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0.91, 0.01, 0);
  gun.add(muzzle);
  // Muzzle brake.
  for (let i = 0; i < 3; i++) {
    addMesh(gun, new THREE.BoxGeometry(0.025, 0.01, 0.075), mats.metalDark, [0.86 + i * 0.028, 0.01, 0]);
  }
  // Spare magazine and grenade on the rig.
  addMesh(torso, new THREE.BoxGeometry(0.08, 0.2, 0.1), mats.metalDark, [-0.05, 0.1, 0.31], [0, 0, -0.2]);
  addMesh(torso, new THREE.BoxGeometry(0.11, 0.17, 0.08), mats.webbing, [0.1, 0.1, -0.31]);
  addMesh(torso, new THREE.SphereGeometry(0.065, 7, 5), mats.armor, [0.26, 0.05, 0.12]);

  const muzzleLight = new THREE.PointLight(0x9fefff, 0, 5.5, 2);
  muzzleLight.position.copy(muzzle.position);
  gun.add(muzzleLight);

  const fillLight = new THREE.PointLight(0x6ee0da, 1.25, 4.2, 2);
  fillLight.position.set(0.3, 1.35, 1.2);
  body.add(fillLight);

  // Aim sight line.
  const sightGeo = new THREE.BufferGeometry();
  sightGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
  const sightMat = new THREE.LineBasicMaterial({
    color: 0x93fff1,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sight = new THREE.Line(sightGeo, sightMat);
  sight.frustumCulled = false;
  scene.add(sight);

  root.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  return {
    root, body, torso, head, legs, gunArm, gun, muzzle, muzzleLight, fillLight, scarfTails, sight, sightMat, mats,
  };
}

export class Player {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    const built = buildModel(this.scene);
    Object.assign(this, built);
    this.root.visible = false;
    this.sight.visible = false;

    this.x = 3;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = true;
    this.crouching = false;
    this.dead = false;

    this.health = 100;
    this.maxHealth = 100;
    this.grenades = 4;
    this.maxGrenades = 5;
    this.weapon = "rifle";
    this.fireCooldown = 0;
    this.grenadeCooldown = 0;
    this.invuln = 0;
    this.hurtTimer = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.dashTrailTimer = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.jumpHeld = false;
    this.aim = new THREE.Vector2(1, 0);
    this.aimVisual = 0;
    this.targetAim = 0;
    this.recoil = 0;
    this.runPhase = 0;
    this.time = 0;
    this.moving = false;
    this.wasGrounded = true;
    this.fell = false;
    this.speedLimit = 6.8;
    this.crouchFactor = 0;
    this.weaponKick = 0;
    this.lastDamageAt = -99;
    this._muzzleWorld = new THREE.Vector3();
    this._center = new THREE.Vector3();
    this._sightEnd = new THREE.Vector3();
    this._hurtBox = { x: 0, y: 0, w: 0.56, h: 1.7 };
  }

  setWeapon(id) {
    if (!WEAPONS[id]) return false;
    this.weapon = id;
    return true;
  }

  resetAt(x, keepWeapon = true) {
    this.x = x;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.health = this.maxHealth;
    this.grounded = true;
    this.dead = false;
    this.fell = false;
    this.invuln = 1.4;
    this.fireCooldown = 0;
    this.grenadeCooldown = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.crouching = false;
    this.facing = 1;
    this.aim.set(1, 0);
    if (!keepWeapon) this.weapon = "rifle";
    this.root.visible = true;
    this.sight.visible = false;
    this.root.position.set(x, 0, 0);
    this.game.ui?.updateHealth(this.health, this.maxHealth);
  }

  get config() {
    return WEAPONS[this.weapon];
  }

  getHitCenter() {
    this._center.set(this.x, this.y + (this.crouching ? 0.6 : 0.95), 0);
    return this._center;
  }

  getHurtBox() {
    const height = this.crouching ? 0.9 : 1.7;
    this._hurtBox.x = this.x - 0.27;
    this._hurtBox.y = this.y;
    this._hurtBox.w = 0.54;
    this._hurtBox.h = height;
    return this._hurtBox;
  }

  muzzleWorldPosition() {
    this.root.updateMatrixWorld(true);
    this.muzzle.getWorldPosition(this._muzzleWorld);
    return this._muzzleWorld;
  }

  update(dt, input) {
    if (this.dead) return;
    this.time += dt;
    const game = this.game;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.grenadeCooldown = Math.max(0, this.grenadeCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.recoil = damp(this.recoil, 0, 12, dt);
    this.weaponKick = damp(this.weaponKick, 0, 8, dt);

    const alive = !this.dead;
    const canControl = game.state === "playing" && alive;
    const hdir = input.left ? -1 : input.right ? 1 : 0;
    if (hdir !== 0) this.facing = hdir;

    if (this.invuln > 0 && !this.fell) {
      this.root.visible = Math.floor(this.invuln * 18) % 2 === 0 || this.invuln > 1.15;
    } else {
      this.root.visible = true;
    }

    if (!canControl) {
      input = { ...input, left: false, right: false, up: false, down: false, jumpPressed: false, jumpHeld: false, fireHeld: false, dashPressed: false, grenadePressed: false };
    }

    // Dash.
    if (input.dashPressed && this.dashCooldown <= 0 && !this.crouching) {
      this.dashTimer = 0.19;
      this.dashCooldown = 1.15;
      this.invuln = Math.max(this.invuln, 0.32);
      this.vx = this.facing * 18.5;
      this.vy = Math.max(this.vy, 1.2);
      game.audio?.dash();
      game.shake.add(0.18);
      game.stats.dashes++;
      this.dashTrailTimer = 0;
    }
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vx = this.facing * 18.5;
      this.vy *= Math.exp(-3 * dt);
      this.dashTrailTimer -= dt;
      if (this.dashTrailTimer <= 0) {
        game.effects.dashTrail(new THREE.Vector3(this.x, this.y, 0), this.facing);
        this.dashTrailTimer = 0.035;
      }
    } else {
      const targetSpeed = (this.crouching ? 2.1 : 6.8) * hdir;
      const accel = this.grounded ? 52 : 34;
      this.vx = damp(this.vx, targetSpeed, accel / 10, dt);
      if (Math.abs(this.vx) < 0.04 && hdir === 0) this.vx = 0;
    }

    // Crouch / aim.
    this.crouching = canControl && this.grounded && input.down && !input.jumpPressed;
    let ax = this.facing;
    let ay = 0;
    if (input.up) {
      if (hdir !== 0) {
        ax = hdir;
        ay = 1;
      } else {
        ax = 0;
        ay = 1;
      }
    } else if (input.down && !this.grounded) {
      if (hdir !== 0) {
        ax = hdir;
        ay = -1;
      } else {
        ax = 0;
        ay = -1;
      }
    } else if (this.crouching) {
      ax = this.facing;
      ay = 0;
    }
    const aLen = Math.hypot(ax, ay) || 1;
    this.aim.set(ax / aLen, ay / aLen);
    this.targetAim = Math.atan2(this.aim.y, this.aim.x * this.facing);
    let delta = ((this.targetAim - this.aimVisual + Math.PI) % TAU + TAU) % TAU - Math.PI;
    this.aimVisual += delta * (1 - Math.exp(-24 * dt));

    // Jumping with coyote time, jump buffering and variable height.
    if (this.grounded) this.coyote = 0.11;
    else this.coyote = Math.max(0, this.coyote - dt);
    if (input.jumpPressed) this.jumpBuffer = 0.13;
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.vy = 11.8;
      this.grounded = false;
      this.jumpBuffer = 0;
      this.coyote = 0;
      game.audio?.jump();
      game.effects.landingDust(new THREE.Vector3(this.x, 0, 0));
      game.stats.jumps++;
    }
    this.jumpHeld = input.jumpHeld;
    if (!input.jumpHeld && this.vy > 2.5) this.vy -= dt * 32;
    this.vy -= 31 * dt;
    this.vy = Math.max(this.vy, -24);

    // Horizontal move and bounds.
    this.x += this.vx * dt;
    const bounds = game.getPlayerBounds();
    this.x = clamp(this.x, bounds.min, bounds.max);

    // Vertical / ground.
    const floor = game.world.floorAt(this.x);
    this.wasGrounded = this.grounded;
    if (floor === null) {
      this.y += this.vy * dt;
      this.grounded = false;
      if (this.y < -3.4 && !this.fell) {
        this.fell = true;
        game.onPlayerFell();
        return;
      }
    } else if (this.y <= 0.001 && this.vy <= 0) {
      if (!this.wasGrounded && this.vy < -6) {
        game.audio?.land();
        game.effects.landingDust(new THREE.Vector3(this.x, 0, 0));
        game.shake.add(clamp(-this.vy * 0.015, 0, 0.22));
      }
      this.y = 0;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.y += this.vy * dt;
      if (this.y <= 0 && this.vy <= 0) {
        this.y = 0;
        this.vy = 0;
        this.grounded = true;
        if (!this.wasGrounded) {
          game.audio?.land();
          game.effects.landingDust(new THREE.Vector3(this.x, 0, 0));
        }
      } else {
        this.grounded = false;
      }
    }

    // Firing.
    if (input.fireHeld && this.fireCooldown <= 0) {
      this.fire();
    }
    if (input.grenadePressed && this.grenadeCooldown <= 0 && this.grenades > 0) {
      this.throwGrenade();
    }

    this.root.position.set(this.x, this.y, 0);
    this.root.scale.x = this.facing;
    this.animate(dt, input);

    // Movement stats for footfalls.
    this.moving = Math.abs(this.vx) > 0.4;
    if (this.grounded && this.moving) {
      game.stats.distance += Math.abs(this.vx) * dt;
    }
  }

  fire() {
    const game = this.game;
    const cfg = this.config;
    this.fireCooldown = cfg.interval;
    this.recoil = 1;
    this.muzzleLight.intensity = 5.5;
    const muzzle = this.muzzleWorldPosition().clone();
    const baseAngle = Math.atan2(this.aim.y, this.aim.x);
    const count = cfg.count;
    for (let i = 0; i < count; i++) {
      const jitter = (Math.random() - 0.5) * cfg.spread * 2;
      let angle = baseAngle + jitter;
      if (count > 1) {
        const spread = cfg.spread * 2;
        angle = baseAngle + (i / (count - 1) - 0.5) * spread + jitter * 0.4;
      }
      const dir = new THREE.Vector2(Math.cos(angle), Math.sin(angle));
      game.bullets.spawnPlayerBullet({
        position: new THREE.Vector3(muzzle.x, muzzle.y, 0.05),
        direction: dir,
        speed: cfg.speed * (0.94 + Math.random() * 0.12),
        damage: cfg.damage,
        life: cfg.life,
        size: cfg.size,
        color: cfg.color,
        core: cfg.core,
        pierce: cfg.pierce ?? 0,
        weapon: cfg.id,
      });
    }
    game.effects.muzzleFlash(muzzle, this.aim, cfg.color, cfg.kick * 1.4);
    const casingDir = new THREE.Vector2(-this.facing, 0.4);
    game.effects.spawnCasing(muzzle, casingDir, 0);
    game.audio?.shoot(this.weapon);
    game.shake.add(cfg.kick * 0.045);
    game.stats.shots += count;
    this.weaponKick = 1;
  }

  throwGrenade() {
    const game = this.game;
    this.grenades--;
    this.grenadeCooldown = 0.72;
    const dir = this.aim.clone();
    const spawn = new THREE.Vector3(this.x + this.facing * 0.35, this.y + 1.35, 0);
    const velocity = new THREE.Vector3(dir.x * 8 + this.vx * 0.25, Math.max(4.6, dir.y * 8 + 5.5), 0);
    game.spawnGrenade(spawn, velocity);
    game.audio?.grenade();
    game.ui.updateGrenades(this.grenades);
    game.stats.grenades++;
  }

  takeDamage(amount, sourceX = null, sourceY = null) {
    if (this.invuln > 0 || this.dead || this.game.state !== "playing") return false;
    if (this.dashTimer > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invuln = 0.95;
    this.hurtTimer = 0.5;
    this.game.ui.updateHealth(this.health, this.maxHealth);
    this.game.ui.flashDamage(amount / this.maxHealth);
    this.game.effects.bloodImpact(new THREE.Vector3(this.x, this.y + (this.crouching ? 0.55 : 1.05), 0), new THREE.Vector3(-this.facing, 0.2));
    this.game.audio?.playerHurt();
    this.game.shake.add(0.62);
    this.game.hitStop = Math.max(this.game.hitStop, 0.06);
    const knockDir = sourceX === null ? -this.facing : Math.sign(this.x - sourceX) || -this.facing;
    this.vx = knockDir * 4.2;
    if (this.grounded) {
      this.vy = 3.2;
      this.grounded = false;
    }
    if (this.health <= 0) {
      this.dead = true;
      this.root.visible = false;
      this.sight.visible = false;
      this.game.onPlayerDeath();
    }
    return true;
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
    this.game.ui.updateHealth(this.health, this.maxHealth);
    this.game.ui.flashHeal();
    this.game.audio?.pickup("health");
  }

  addGrenades(count = 1) {
    this.grenades = Math.min(this.maxGrenades, this.grenades + count);
    this.game.ui.updateGrenades(this.grenades);
  }

  animate(dt, input) {
    const moving = this.grounded && Math.abs(this.vx) > 0.5;
    const speedAbs = Math.abs(this.vx);
    if (moving) this.runPhase += dt * (8 + speedAbs * 1.25);
    else this.runPhase += dt * 2.5;
    const swing = Math.sin(this.runPhase);
    const swing2 = Math.sin(this.runPhase + Math.PI);
    const runBlend = moving ? clamp(speedAbs / 6.8, 0, 1) : 0;
    this.crouchFactor = damp(this.crouchFactor, this.crouching ? 1 : 0, 15, dt);
    const c = this.crouchFactor;
    const airborne = !this.grounded;
    const dash = this.dashTimer > 0;

    // Body posture.
    this.body.position.y = -0.29 * c;
    this.torso.rotation.z = -0.11 * runBlend - 0.13 * c + (airborne ? 0.04 : 0) + (dash ? 0.2 : 0);
    this.torso.rotation.x = Math.sin(this.time * 2.1) * 0.014;
    this.torso.scale.y = 1 + Math.sin(this.time * 2.4) * 0.008 - c * 0.035;
    this.head.rotation.z = -0.05 - c * 0.16 + Math.sin(this.time * 1.7) * 0.015;

    // Legs.
    if (this.legs) {
      for (let i = 0; i < this.legs.length; i++) {
        const leg = this.legs[i];
        const phase = i === 0 ? swing : swing2;
        if (airborne) {
          const tuck = this.vy > 0 ? 0.55 : 0.25;
          leg.legPivot.rotation.z = damp(leg.legPivot.rotation.z, (i === 0 ? 0.65 : -0.2) * tuck, 12, dt);
          leg.knee.rotation.z = damp(leg.knee.rotation.z, i === 0 ? -1.25 : -0.7, 12, dt);
          leg.foot.rotation.z = damp(leg.foot.rotation.z, 0.25, 10, dt);
        } else if (dash) {
          leg.legPivot.rotation.z = damp(leg.legPivot.rotation.z, i === 0 ? 0.8 : -0.5, 18, dt);
          leg.knee.rotation.z = damp(leg.knee.rotation.z, -0.9, 18, dt);
          leg.foot.rotation.z = damp(leg.foot.rotation.z, 0.3, 18, dt);
        } else if (c > 0.02) {
          leg.legPivot.rotation.z = 0.95 * c;
          leg.knee.rotation.z = -1.62 * c;
          leg.foot.rotation.z = 0.68 * c;
        } else {
          leg.legPivot.rotation.z = damp(leg.legPivot.rotation.z, phase * 0.72 * runBlend, 15, dt);
          leg.knee.rotation.z = damp(leg.knee.rotation.z, -Math.max(0, -phase) * 1.25 * runBlend - 0.06, 16, dt);
          leg.foot.rotation.z = damp(leg.foot.rotation.z, Math.max(0, phase) * 0.3 * runBlend + 0.04, 16, dt);
        }
      }
    }

    // Aiming pose.
    this.gunArm.rotation.z = this.aimVisual;
    this.gunArm.position.y = 0.44 - c * 0.1 + Math.sin(this.time * 2.2) * 0.006 - runBlend * 0.015;
    this.gunArm.position.x = 0.03 - this.recoil * 0.06;
    this.torso.position.y = 1.06 - c * 0.02;
    this.gun.position.x = 0.39 - this.recoil * 0.09;
    this.gun.rotation.z = -this.recoil * 0.045;
    this.muzzleLight.position.copy(this.muzzle.position);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 35);
    this.fillLight.intensity = 0.7 + Math.sin(this.time * 1.3) * 0.08;

    // Bandana ribbons.
    for (const tail of this.scarfTails) {
      tail.pivot.rotation.z = 0.28 + Math.sin(this.time * 4 + tail.phase) * 0.11 + runBlend * 0.22 + (this.vy > 0 ? -0.2 : 0);
      tail.pivot.rotation.y = Math.sin(this.time * 2.3 + tail.phase) * 0.2;
      tail.mesh.rotation.x = Math.sin(this.time * 3.1 + tail.phase) * 0.18;
    }

    this.root.position.y = this.y;

    // Aim sight only when aiming vertically, subtle and useful.
    const verticalAim = Math.abs(this.aim.y) > 0.2;
    if (verticalAim && this.game.state === "playing") {
      const muzzle = this.muzzleWorldPosition();
      this._sightEnd.copy(muzzle).addScaledVector(new THREE.Vector3(this.aim.x, this.aim.y, 0), 4.2);
      const attr = this.sight.geometry.attributes.position;
      attr.setXYZ(0, muzzle.x, muzzle.y, 0.08);
      attr.setXYZ(1, this._sightEnd.x, this._sightEnd.y, 0.08);
      attr.needsUpdate = true;
      this.sight.visible = true;
      this.sightMat.opacity = 0.12 + Math.sin(this.time * 10) * 0.03;
    } else {
      this.sight.visible = false;
    }
    this.sightMat.color.setHex(this.config.color);

    this.root.updateMatrixWorld(true);
  }
}
