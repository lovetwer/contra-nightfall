import * as THREE from "three";
import { clamp, damp, rand } from "./utils.js";

const MAT = (color, opts = {}) => new THREE.MeshStandardMaterial({
  color,
  roughness: opts.roughness ?? 0.7,
  metalness: opts.metalness ?? 0.18,
  emissive: opts.emissive ?? 0x000000,
  emissiveIntensity: opts.emissiveIntensity ?? 1,
  flatShading: opts.flatShading ?? false,
});

function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeMuzzleGlow(world, color = 0xff4438) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: world.textures.soft,
    color,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  sprite.scale.setScalar(0.5);
  sprite.visible = false;
  return sprite;
}

class EnemyBase {
  constructor(game, def) {
    this.game = game;
    this.def = def;
    this.type = def.type;
    this.x = def.x;
    this.y = def.y ?? 0;
    this.z = 0;
    this.facing = -1;
    this.health = 50;
    this.maxHealth = 50;
    this.active = false;
    this.dead = false;
    this.dying = 0;
    this.activationRange = 18;
    this.contact = 12;
    this.contactTimer = 0;
    this.hitW = 0.65;
    this.hitH = 1.7;
    this.hitOffsetY = 0;
    this.headHeight = 1.35;
    this.score = 100;
    this.aiming = 0;
    this.shootCooldown = rand(0.5, 1.4);
    this.burstRemaining = 0;
    this.burstTimer = 0;
    this.burstCount = 3;
    this.burstInterval = 0.12;
    this.flashTimer = 0;
    this.flinch = 0;
    this.deathSpin = rand(-1, 1);
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.group.position.set(this.x, this.y, 0);
    this.game.scene.add(this.group);
    this.flashMaterials = [];
    this.matStates = [];
    this.muzzle = null;
    this.muzzleGlow = null;
    this.timeOffset = rand(0, 10);
    this.speed = 1.8;
    this.dropChance = 0.08;
    this._muzzlePos = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._hitPos = new THREE.Vector3();
    this._localAngle = 0;
  }

  registerMaterials(root) {
    const seen = new Set();
    root.traverse((child) => {
      if (!child.isMesh) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        this.flashMaterials.push(mat);
        this.matStates.push({
          mat,
          color: mat.color ? mat.color.clone() : null,
          emissive: mat.emissive ? mat.emissive.clone() : null,
          emissiveIntensity: mat.emissiveIntensity,
        });
      }
    });
  }

  setFlash(on) {
    for (const s of this.matStates) {
      if (s.color) s.mat.color.copy(on ? new THREE.Color(0xffe7d2) : s.color);
      if (s.emissive) s.mat.emissive.setHex(on ? 0xffb080 : s.emissive.getHex());
    }
  }

  update(dt, time) {
    const player = this.game.player;
    const px = player.x;
    if (this.dead) {
      this.dying -= dt;
      if (this.dying > 0) {
        this.group.rotation.z += dt * this.deathSpin * 3;
        this.group.position.y -= dt * 2.2;
        this.group.position.x += dt * this.deathSpin * 0.4;
      } else {
        this.group.visible = false;
      }
      return;
    }
    this.flashTimer -= dt;
    if (this.flashTimer <= 0 && this.flashTimer > -0.1) this.setFlash(false);
    this.contactTimer = Math.max(0, this.contactTimer - dt);
    this.flinch = Math.max(0, this.flinch - dt);

    const dx = px - this.x;
    const near = Math.abs(dx) < this.activationRange && this.game.state === "playing";
    if (!this.active && near) {
      this.active = true;
      this.onActivate();
    }
    this.group.visible = Math.abs(dx) < 31 || this.dead;
    if (!this.active) {
      this.idle(dt, time);
      return;
    }
    this.facing = dx >= 0 ? 1 : -1;
    this.group.scale.x = this.facing;
    this.combat(dt, time, dx);

    if (this.contactTimer <= 0) {
      const hb = player.getHurtBox();
      if (
        this.x + this.hitW * 0.5 > hb.x &&
        this.x - this.hitW * 0.5 < hb.x + hb.w &&
        this.y + this.hitH > hb.y &&
        this.y < hb.y + hb.h
      ) {
        if (player.takeDamage(this.contact, this.x, this.y)) this.contactTimer = 1;
      }
    }
    if (this.aiming > 0) {
      this.aiming -= dt;
      if (this.muzzleGlow) {
        this.muzzleGlow.visible = true;
        const pulse = 0.8 + Math.sin(this.game.time * 30) * 0.25;
        this.muzzleGlow.scale.setScalar(this.muzzleGlowScale * pulse);
      }
      if (this.aiming <= 0) {
        if (this.muzzleGlow) this.muzzleGlow.visible = false;
        this.burstRemaining = this.burstCount;
        this.burstTimer = 0;
        this.shootCooldown = this.shootDelay;
      }
    }
    if (this.burstRemaining > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.fireShot();
        this.burstRemaining--;
        this.burstTimer = this.burstInterval;
      }
    }
  }

  onActivate() {}

  idle(dt, time) {
    this.body.position.y = Math.sin(time * 1.4 + this.timeOffset) * 0.008;
  }

  combat() {}

  startAim(seconds) {
    if (this.aiming > 0 || this.burstRemaining > 0) return;
    this.aiming = seconds;
  }

  muzzlePosition() {
    if (this.muzzle) {
      this.group.updateMatrixWorld(true);
      this.muzzle.getWorldPosition(this._muzzlePos);
      return this._muzzlePos;
    }
    return this._muzzlePos.set(this.x, this.y + 1.2, 0);
  }

  aimLocalAtPlayer() {
    const player = this.game.player;
    const tx = player.x;
    const ty = player.getHitCenter().y;
    const mx = this.x;
    const my = this.y + 1.2;
    const localDx = (tx - mx) * this.facing;
    const localDy = ty - my;
    return Math.atan2(localDy, Math.max(0.1, localDx));
  }

  fireShot() {
    const px = this.game.player.x;
    const py = this.game.player.getHitCenter().y;
    const muzzle = this.muzzlePosition();
    const dir = new THREE.Vector2(px - muzzle.x, py - muzzle.y);
    dir.normalize();
    dir.rotateAround(new THREE.Vector2(0, 0), rand(-0.05, 0.05));
    this.game.bullets.spawnEnemyBullet({
      position: muzzle.clone(),
      direction: dir,
      speed: 11.5,
      damage: 9,
      color: 0xff5a3c,
      size: 1,
      kind: "bolt",
    });
    this.game.effects.muzzleFlash(muzzle, dir, 0xff7a45, 0.7);
    this.game.audio?.enemyShoot();
  }

  takeHit(damage, hitPos, bullet = null) {
    if (this.dead) return { killed: false, damage: 0 };
    const headshot = this.headHeight !== null && hitPos.y > this.y + this.headHeight && this.type !== "drone" && this.type !== "turret";
    const amount = damage * (headshot ? 1.65 : 1);
    this.health -= amount;
    this.flashTimer = 0.075;
    this.flinch = 0.16;
    this.setFlash(true);
    this.game.effects.enemyHit(hitPos, bullet?.direction ?? new THREE.Vector2(1, 0), this.armored ?? false);
    this.game.stats.hits++;
    if (this.health <= 0) {
      this.die();
      return { killed: true, damage: amount, headshot };
    }
    this.game.audio?.impact();
    return { killed: false, damage: amount, headshot };
  }

  die() {
    this.dead = true;
    this.active = false;
    this.dying = 1.15;
    this.deathSpin = rand(-1.6, 1.6);
    const pos = new THREE.Vector3(this.x, this.y + Math.min(1.3, this.hitH * 0.6), 0);
    this.game.onEnemyKilled(this, pos);
    this.game.audio?.explosion(this.type === "heavy" ? 0.65 : 0.35);
  }

  dispose() {
    this.game.scene.remove(this.group);
    this.group.traverse((child) => {
      if (child.isMesh) {
        child.geometry?.dispose?.();
      }
    });
  }
}

export class Grunt extends EnemyBase {
  constructor(game, def) {
    super(game, def);
    this.health = this.maxHealth = def.variant === "officer" ? 64 : 46;
    this.score = def.variant === "officer" ? 220 : 120;
    this.hitW = 0.6;
    this.hitH = 1.7;
    this.headHeight = 1.28;
    this.activationRange = 17;
    this.speed = rand(1.35, 2.15);
    this.stopRange = rand(7.5, 10);
    this.aimTime = rand(0.26, 0.42);
    this.burstCount = randIntSafe(2, 4);
    this.burstInterval = 0.13;
    this.shootDelay = rand(1.2, 2.0);
    this.contact = 12;
    this.muzzleGlowScale = 0.6;
    this.build(def.variant === "officer");
  }

  build(officer) {
    const world = this.game.world;
    const uniform = officer ? 0x5a2b25 : 0x3b4035;
    const accent = officer ? 0xb5382e : 0x772f28;
    const mats = {
      uniform: MAT(uniform, { roughness: 0.9 }),
      vest: MAT(0x20241f, { roughness: 0.6, metalness: 0.3 }),
      skin: MAT(0x8d664a),
      red: MAT(accent, { roughness: 0.75 }),
      metal: MAT(0x2b3030, { roughness: 0.32, metalness: 0.8 }),
      cloth: MAT(0x292819, { roughness: 1 }),
      eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4a3a).multiplyScalar(2.2), toneMapped: false }),
    };
    this.materials = mats;
    const v = new THREE.Group();
    this.body.add(v);
    // Legs.
    this.legs = [];
    for (let i = 0; i < 2; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.84, i === 0 ? 0.12 : -0.12);
      v.add(pivot);
      addMesh(pivot, new THREE.CapsuleGeometry(0.1, 0.3, 4, 7), mats.cloth, [0, -0.23, 0]);
      addMesh(pivot, new THREE.BoxGeometry(0.23, 0.13, 0.15), mats.metal, [0.06, -0.48, 0]);
      this.legs.push(pivot);
    }
    // Torso.
    addMesh(v, new THREE.CapsuleGeometry(0.2, 0.32, 5, 9), mats.uniform, [0, 1.14, 0], [0, 0, 0], [0.82, 1, 1.05]);
    addMesh(v, new THREE.BoxGeometry(0.26, 0.38, 0.45), mats.vest, [0.04, 1.2, 0]);
    addMesh(v, new THREE.BoxGeometry(0.11, 0.14, 0.17), mats.red, [0.19, 1.35, 0.12]);
    // Head.
    addMesh(v, new THREE.SphereGeometry(0.14, 10, 8), mats.skin, [0.02, 1.58, 0], [0, 0, 0], [0.94, 1, 0.94]);
    addMesh(v, new THREE.SphereGeometry(0.17, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.vest, [0.02, 1.62, 0], [0, 0, 0], [1, 1.04, 1]);
    addMesh(v, new THREE.BoxGeometry(0.08, 0.055, 0.22), mats.eye, [0.15, 1.57, 0]);
    addMesh(v, new THREE.BoxGeometry(0.13, 0.16, 0.16), mats.metal, [0.03, 1.47, 0]);
    // Arms and weapon.
    const gunArm = new THREE.Group();
    gunArm.position.set(0.02, 1.33, 0.02);
    v.add(gunArm);
    addMesh(gunArm, new THREE.CapsuleGeometry(0.065, 0.2, 4, 6), mats.uniform, [0.13, 0, 0.23], [0, 0, Math.PI / 2]);
    addMesh(gunArm, new THREE.CapsuleGeometry(0.055, 0.2, 4, 6), mats.skin, [0.3, -0.05, 0.12], [0, 0, Math.PI / 2 + 0.12]);
    const gun = new THREE.Group();
    gun.position.set(0.24, -0.04, 0);
    gunArm.add(gun);
    addMesh(gun, new THREE.BoxGeometry(0.46, 0.12, 0.1), mats.metal, [0.18, 0, 0]);
    addMesh(gun, new THREE.BoxGeometry(0.17, 0.14, 0.08), mats.vest, [-0.12, 0, 0]);
    addMesh(gun, new THREE.CylinderGeometry(0.02, 0.027, 0.35, 6), mats.metal, [0.55, 0, 0], [0, 0, Math.PI / 2]);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0.73, 0, 0);
    gun.add(this.muzzle);
    this.muzzleGlow = makeMuzzleGlow(world);
    this.muzzleGlow.position.copy(this.muzzle.position);
    gun.add(this.muzzleGlow);
    this.gunArm = gunArm;
    this.gun = gun;
    // Backpack / pouches.
    addMesh(v, new THREE.BoxGeometry(0.2, 0.3, 0.32), mats.cloth, [-0.18, 1.2, 0]);
    addMesh(v, new THREE.BoxGeometry(0.07, 0.09, 0.12), mats.cloth, [0.21, 1.0, 0.05]);
    this.registerMaterials(this.group);
    this.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    this.legPhase = rand(0, Math.PI * 2);
    this.bodyBob = rand(0, 4);
    this.hasOfficerVisor = officer;
  }

  idle(dt, time) {
    this.legs[0].rotation.z = Math.sin(time * 1.1 + this.timeOffset) * 0.03;
    this.legs[1].rotation.z = -Math.sin(time * 1.1 + this.timeOffset) * 0.03;
    this.body.position.y = Math.sin(time * 1.2 + this.timeOffset) * 0.01;
    this.gunArm.rotation.z = Math.sin(time * 1.0 + this.timeOffset) * 0.03;
  }

  onActivate() {
    this.shootCooldown = rand(0.4, 1.1);
  }

  combat(dt, time, dx) {
    const player = this.game.player;
    const dist = Math.abs(dx);
    let moving = false;
    if (this.aiming <= 0 && this.burstRemaining <= 0) {
      if (dist > this.stopRange) {
        this.body.position.x += Math.sign(dx) * 0;
        const dir = Math.sign(dx);
        // The group is mirrored by facing, so movement is in world space.
        this.x += dir * this.speed * dt;
        moving = true;
      } else if (dist < 4.4) {
        this.x -= Math.sign(dx) * this.speed * 0.55 * dt;
        moving = true;
      }
      this.shootCooldown -= dt;
      if (this.shootCooldown <= 0 && dist < 18) {
        this.startAim(this.aimTime);
      }
    }
    this.x = clamp(this.x, 1, 193);
    this.group.position.x = this.x;
    this.group.scale.x = this.facing;

    // Aiming.
    const targetAngle = this.aimLocalAtPlayer();
    this.gunArm.rotation.z = damp(this.gunArm.rotation.z, targetAngle, 22, dt);
    if (this.aiming > 0) {
      this.body.position.x = -Math.sin(time * 20) * 0.012;
    } else {
      this.body.position.x = 0;
    }

    // Walk cycle.
    if (moving) this.legPhase += dt * (5 + this.speed * 2.5);
    const swing = Math.sin(this.legPhase);
    this.legs[0].rotation.z = moving ? swing * 0.5 : damp(this.legs[0].rotation.z, 0, 12, dt);
    this.legs[1].rotation.z = moving ? -swing * 0.5 : damp(this.legs[1].rotation.z, 0, 12, dt);
    this.body.rotation.z = damp(this.body.rotation.z, this.flinch > 0 ? -0.14 : moving ? 0.04 : 0, 15, dt);
    this.body.position.y = Math.sin(this.legPhase * 2) * 0.025 * (moving ? 1 : 0.18) + Math.sin(time * 1.8 + this.bodyBob) * 0.006;
  }

  fireShot() {
    const muzzle = this.muzzlePosition().clone();
    const target = this.game.player.getHitCenter();
    const dir = new THREE.Vector2(target.x - muzzle.x, target.y - muzzle.y).normalize();
    dir.rotateAround(new THREE.Vector2(), rand(-0.055, 0.055));
    this.game.bullets.spawnEnemyBullet({
      position: muzzle,
      direction: dir,
      speed: 12.2,
      damage: this.hasOfficerVisor ? 10 : 8,
      color: 0xff5738,
      size: 0.9,
      kind: "bolt",
    });
    this.game.effects.muzzleFlash(muzzle, dir, 0xff7345, 0.65);
    this.game.audio?.enemyShoot();
  }
}

function randIntSafe(min, max) {
  return Math.floor(rand(min, max + 1));
}

export class Heavy extends EnemyBase {
  constructor(game, def) {
    super(game, def);
    this.health = this.maxHealth = 168;
    this.score = 380;
    this.hitW = 0.95;
    this.hitH = 2.1;
    this.headHeight = 1.56;
    this.activationRange = 19;
    this.speed = 1.05;
    this.stopRange = 11;
    this.aimTime = 0.55;
    this.burstCount = 2;
    this.burstInterval = 0.42;
    this.shootDelay = rand(1.9, 2.6);
    this.contact = 18;
    this.armored = true;
    this.muzzleGlowScale = 0.9;
    this.build();
  }

  build() {
    const world = this.game.world;
    const mats = {
      armor: MAT(0x3b3931, { roughness: 0.55, metalness: 0.5 }),
      plate: MAT(0x5c2d26, { roughness: 0.6, metalness: 0.32 }),
      dark: MAT(0x1c211f, { roughness: 0.5, metalness: 0.45 }),
      metal: MAT(0x343c3b, { roughness: 0.32, metalness: 0.78 }),
      cloth: MAT(0x2b291c, { roughness: 1 }),
      eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3d33).multiplyScalar(2.5), toneMapped: false }),
    };
    this.materials = mats;
    const v = new THREE.Group();
    this.body.add(v);
    this.legs = [];
    for (let i = 0; i < 2; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(0, 1.02, i === 0 ? 0.16 : -0.16);
      v.add(pivot);
      addMesh(pivot, new THREE.CapsuleGeometry(0.14, 0.4, 4, 7), mats.cloth, [0, -0.28, 0]);
      addMesh(pivot, new THREE.BoxGeometry(0.32, 0.2, 0.22), mats.metal, [0.08, -0.62, 0]);
      addMesh(pivot, new THREE.BoxGeometry(0.22, 0.18, 0.22), mats.armor, [0.01, -0.05, 0]);
      this.legs.push(pivot);
    }
    addMesh(v, new THREE.CapsuleGeometry(0.31, 0.5, 6, 10), mats.armor, [0, 1.45, 0], [0, 0, 0], [0.95, 1, 1.2]);
    addMesh(v, new THREE.BoxGeometry(0.4, 0.52, 0.68), mats.plate, [0.06, 1.52, 0]);
    addMesh(v, new THREE.BoxGeometry(0.3, 0.22, 0.62), mats.dark, [0.24, 1.64, 0]);
    addMesh(v, new THREE.BoxGeometry(0.12, 0.14, 0.3), mats.armor, [-0.03, 1.8, 0]);
    addMesh(v, new THREE.SphereGeometry(0.19, 10, 8), mats.dark, [0.02, 1.94, 0], [0, 0, 0], [0.9, 1, 0.9]);
    addMesh(v, new THREE.BoxGeometry(0.07, 0.05, 0.25), mats.eye, [0.18, 1.95, 0]);
    addMesh(v, new THREE.BoxGeometry(0.2, 0.16, 0.3), mats.metal, [0, 1.85, 0.26]);
    addMesh(v, new THREE.BoxGeometry(0.15, 0.15, 0.15), mats.metal, [-0.1, 1.78, 0.34], [0, 0.3, 0]);
    // Shield plate.
    addMesh(v, new THREE.BoxGeometry(0.09, 0.75, 0.55), mats.plate, [0.31, 1.3, 0.34], [0, 0, -0.08]);
    // Heavy weapon.
    const gunArm = new THREE.Group();
    gunArm.position.set(0.06, 1.5, 0.02);
    v.add(gunArm);
    addMesh(gunArm, new THREE.CapsuleGeometry(0.09, 0.25, 4, 6), mats.armor, [0.14, 0, 0.26], [0, 0, Math.PI / 2]);
    const gun = new THREE.Group();
    gun.position.set(0.25, -0.03, 0);
    gunArm.add(gun);
    addMesh(gun, new THREE.BoxGeometry(0.55, 0.2, 0.2), mats.metal, [0.2, 0, 0]);
    addMesh(gun, new THREE.CylinderGeometry(0.08, 0.11, 0.55, 8), mats.dark, [0.56, 0.02, 0], [0, 0, Math.PI / 2]);
    addMesh(gun, new THREE.CylinderGeometry(0.03, 0.04, 0.2, 6), mats.metal, [0.42, -0.06, 0.15], [0, 0, Math.PI / 2]);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0.87, 0.02, 0);
    gun.add(this.muzzle);
    this.muzzleGlow = makeMuzzleGlow(world, 0xff3b2f);
    this.muzzleGlow.position.copy(this.muzzle.position);
    this.muzzleGlow.scale.setScalar(0.9);
    gun.add(this.muzzleGlow);
    this.gunArm = gunArm;
    this.gun = gun;
    addMesh(v, new THREE.BoxGeometry(0.3, 0.4, 0.5), mats.dark, [-0.26, 1.4, 0]);
    addMesh(v, new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), mats.metal, [-0.34, 1.65, 0.22], [0.2, 0, 0.2]);
    this.registerMaterials(this.group);
    this.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    this.legPhase = rand(0, 6.28);
  }

  idle(dt, time) {
    this.legs[0].rotation.z = Math.sin(time * 0.9 + this.timeOffset) * 0.02;
    this.legs[1].rotation.z = -Math.sin(time * 0.9 + this.timeOffset) * 0.02;
    this.body.position.y = Math.sin(time * 1.1 + this.timeOffset) * 0.015;
  }

  onActivate() {
    this.shootCooldown = rand(0.7, 1.4);
  }

  combat(dt, time, dx) {
    const dist = Math.abs(dx);
    let moving = false;
    if (this.aiming <= 0 && this.burstRemaining <= 0) {
      if (dist > this.stopRange) {
        this.x += Math.sign(dx) * this.speed * dt;
        moving = true;
      }
      this.shootCooldown -= dt;
      if (this.shootCooldown <= 0 && dist < 20) {
        this.startAim(this.aimTime);
      }
    }
    this.x = clamp(this.x, 1, 193);
    this.group.position.x = this.x;
    this.group.scale.x = this.facing;
    const targetAngle = this.aimLocalAtPlayer();
    this.gunArm.rotation.z = damp(this.gunArm.rotation.z, targetAngle, 12, dt);
    if (moving) this.legPhase += dt * 4.0;
    const swing = Math.sin(this.legPhase);
    this.legs[0].rotation.z = moving ? swing * 0.28 : damp(this.legs[0].rotation.z, 0, 8, dt);
    this.legs[1].rotation.z = moving ? -swing * 0.28 : damp(this.legs[1].rotation.z, 0, 8, dt);
    this.body.rotation.z = damp(this.body.rotation.z, this.flinch > 0 ? -0.08 : moving ? 0.03 : 0, 12, dt);
    this.body.position.y = Math.sin(this.legPhase * 2) * 0.035 * (moving ? 1 : 0.1) + Math.sin(time * 1.4) * 0.008;
  }

  fireShot() {
    const muzzle = this.muzzlePosition().clone();
    const target = this.game.player.getHitCenter();
    const dir = new THREE.Vector2(target.x - muzzle.x, target.y - muzzle.y).normalize();
    dir.rotateAround(new THREE.Vector2(), rand(-0.03, 0.03));
    this.game.bullets.spawnEnemyBullet({
      position: muzzle,
      direction: dir,
      speed: 9.5,
      damage: 18,
      color: 0xff6634,
      size: 1.4,
      kind: "rocket",
      homing: 0.7,
    });
    this.game.effects.muzzleFlash(muzzle, dir, 0xff622e, 1.5);
    this.game.effects.explosion(muzzle, 0.18, 0xff6b37, 0.08);
    this.game.audio?.heavyShoot();
    this.game.shake.add(0.06);
  }
}

export class Drone extends EnemyBase {
  constructor(game, def) {
    super(game, def);
    this.health = this.maxHealth = 38;
    this.score = 180;
    this.hitW = 0.8;
    this.hitH = 0.7;
    this.hitOffsetY = 0;
    this.y = def.y ?? 3.4;
    this.baseY = this.y;
    this.activationRange = 20;
    this.contact = 14;
    this.aimTime = 0.38;
    this.burstCount = 2;
    this.burstInterval = 0.2;
    this.shootDelay = rand(1.2, 1.9);
    this.speed = 2.2;
    this.muzzleGlowScale = 0.55;
    this.headHeight = null;
    this.build();
  }

  build() {
    const world = this.game.world;
    const mats = {
      hull: MAT(0x2c3433, { roughness: 0.36, metalness: 0.72 }),
      panel: MAT(0x49413a, { roughness: 0.55, metalness: 0.4 }),
      dark: MAT(0x101716, { roughness: 0.5, metalness: 0.5 }),
      rotor: MAT(0x171d1d, { roughness: 0.3, metalness: 0.85 }),
      eye: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2e28).multiplyScalar(2.5), toneMapped: false }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5b30).multiplyScalar(1.6), toneMapped: false }),
    };
    this.materials = mats;
    this.rotors = [];
    addMesh(this.body, new THREE.SphereGeometry(0.34, 12, 9), mats.hull, [0, 0, 0], [0, 0, 0], [1.3, 0.75, 1]);
    addMesh(this.body, new THREE.BoxGeometry(0.28, 0.15, 0.25), mats.dark, [0.03, 0.04, 0]);
    addMesh(this.body, new THREE.SphereGeometry(0.08, 8, 6), mats.eye, [0.36, 0.02, 0]);
    addMesh(this.body, new THREE.CylinderGeometry(0.04, 0.04, 0.35, 5), mats.dark, [-0.22, 0.16, 0]);
    addMesh(this.body, new THREE.SphereGeometry(0.025, 5, 4), new THREE.MeshBasicMaterial({ color: 0xffa342 }), [-0.22, 0.34, 0]);
    for (const side of [-1, 1]) {
      addMesh(this.body, new THREE.BoxGeometry(0.3, 0.067, 0.11), mats.panel, [0, 0.02, side * 0.36]);
      const rotor = new THREE.Group();
      rotor.position.set(0, 0.13, side * 0.44);
      this.body.add(rotor);
      addMesh(rotor, new THREE.BoxGeometry(0.82, 0.015, 0.06), mats.rotor, [0, 0, 0]);
      addMesh(rotor, new THREE.BoxGeometry(0.06, 0.015, 0.82), mats.rotor, [0, 0, 0]);
      this.rotors.push(rotor);
      addMesh(this.body, new THREE.CylinderGeometry(0.035, 0.05, 0.2, 5), mats.dark, [0, 0.1, side * 0.38]);
    }
    const gun = new THREE.Group();
    gun.position.set(0.25, -0.17, 0);
    this.body.add(gun);
    addMesh(gun, new THREE.CylinderGeometry(0.045, 0.045, 0.35, 6), mats.dark, [0.12, 0, 0], [0, 0, Math.PI / 2]);
    addMesh(gun, new THREE.BoxGeometry(0.2, 0.11, 0.17), mats.panel, [-0.04, 0, 0]);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0.33, 0, 0);
    gun.add(this.muzzle);
    this.muzzleGlow = makeMuzzleGlow(world, 0xff352a);
    this.muzzleGlow.position.copy(this.muzzle.position);
    this.muzzleGlow.scale.setScalar(0.5);
    gun.add(this.muzzleGlow);
    this.gun = gun;
    addMesh(this.body, new THREE.BoxGeometry(0.5, 0.05, 0.05), mats.dark, [-0.04, -0.25, 0.16], [0.2, 0, 0]);
    addMesh(this.body, new THREE.BoxGeometry(0.5, 0.05, 0.05), mats.dark, [-0.04, -0.25, -0.16], [-0.2, 0, 0]);
    this.registerMaterials(this.group);
    this.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    this.hoverPhase = rand(0, 8);
    this.animTilt = 0;
  }

  update(dt, time) {
    if (this.dead) {
      this.dying -= dt;
      this.body.rotation.z += dt * this.deathSpin * 4;
      this.y -= dt * 9;
      this.y = Math.max(this.y, 0.2);
      this.group.position.y = this.y;
      if (this.dying <= 0) this.group.visible = false;
      return;
    }
    super.update(dt, time);
    this.rotors.forEach((r, i) => (r.rotation.y += dt * (i === 0 ? 42 : -42)));
  }

  idle(dt, time) {
    this.y = this.baseY + Math.sin(time * 1.5 + this.hoverPhase) * 0.2;
    this.group.position.y = this.y;
    this.body.rotation.z = Math.sin(time * 0.9 + this.hoverPhase) * 0.06;
  }

  onActivate() {
    this.shootCooldown = rand(0.6, 1.3);
  }

  combat(dt, time, dx) {
    const player = this.game.player;
    const desiredX = player.x + Math.sin(time * 0.9 + this.hoverPhase) * 5 + 3.5;
    this.x = damp(this.x, clamp(desiredX, 4, 193), 0.9, dt);
    this.y = damp(this.y, (this.baseY + 1.2) + Math.sin(time * 1.7 + this.hoverPhase) * 0.6, 1.2, dt);
    this.group.position.set(this.x, this.y, 0);
    this.group.scale.x = this.facing;
    const targetAngle = this.aimLocalAtPlayer();
    this.gun.rotation.z = damp(this.gun.rotation.z, targetAngle, 9, dt);
    this.body.rotation.z = Math.sin(time * 1.3 + this.hoverPhase) * 0.1 + clamp((this.x - player.x) * 0.01, -0.18, 0.18);
    this.body.rotation.y = Math.sin(time * 0.8) * 0.12;
    this.rotors.forEach((r, i) => (r.rotation.y += dt * (i === 0 ? 45 : -45)));
    if (this.aiming <= 0 && this.burstRemaining <= 0) {
      this.shootCooldown -= dt;
      if (this.shootCooldown <= 0) this.startAim(this.aimTime);
    }
  }

  fireShot() {
    const muzzle = this.muzzlePosition().clone();
    const target = this.game.player.getHitCenter();
    const dir = new THREE.Vector2(target.x - muzzle.x, target.y - muzzle.y).normalize();
    dir.rotateAround(new THREE.Vector2(), rand(-0.05, 0.05));
    this.game.bullets.spawnEnemyBullet({
      position: muzzle,
      direction: dir,
      speed: 13.5,
      damage: 10,
      color: 0xff4a32,
      size: 0.85,
      kind: "bolt",
    });
    this.game.effects.muzzleFlash(muzzle, dir, 0xff5738, 0.5);
    this.game.audio?.enemyShoot();
  }

  die() {
    this.dead = true;
    this.active = false;
    this.dying = 0.8;
    this.deathSpin = rand(-2, 2);
    const pos = new THREE.Vector3(this.x, this.y, 0);
    this.game.onEnemyKilled(this, pos);
    this.game.effects.explosion(pos, 0.55, 0xff7838, 0.32);
    this.game.audio?.explosion(0.6);
  }
}

export class Turret extends EnemyBase {
  constructor(game, def) {
    super(game, def);
    this.health = this.maxHealth = 104;
    this.score = 260;
    this.hitW = 1.0;
    this.hitH = 1.35;
    this.headHeight = null;
    this.activationRange = 19;
    this.contact = 12;
    this.aimTime = 0.48;
    this.burstCount = 4;
    this.burstInterval = 0.11;
    this.shootDelay = rand(1.5, 2.2);
    this.muzzleGlowScale = 0.6;
    this.build();
  }

  build() {
    const world = this.game.world;
    const mats = {
      metal: MAT(0x353e3c, { roughness: 0.35, metalness: 0.8 }),
      dark: MAT(0x161c1b, { roughness: 0.4, metalness: 0.6 }),
      rust: MAT(0x6b3d2a, { roughness: 0.8, metalness: 0.22 }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3a2a).multiplyScalar(2.4), toneMapped: false }),
    };
    this.materials = mats;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      addMesh(this.body, new THREE.BoxGeometry(0.14, 0.8, 0.14), mats.metal, [Math.cos(a) * 0.35, 0.3, Math.sin(a) * 0.35], [Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25]);
    }
    addMesh(this.body, new THREE.BoxGeometry(0.9, 0.22, 0.9), mats.dark, [0, 0.72, 0]);
    const head = new THREE.Group();
    head.position.set(0, 0.92, 0);
    this.body.add(head);
    addMesh(head, new THREE.CylinderGeometry(0.3, 0.38, 0.36, 10), mats.metal, [0, 0, 0]);
    addMesh(head, new THREE.BoxGeometry(0.55, 0.33, 0.55), mats.rust, [0.03, 0.12, 0]);
    addMesh(head, new THREE.BoxGeometry(0.15, 0.13, 0.3), mats.dark, [-0.08, 0.3, 0]);
    addMesh(head, new THREE.SphereGeometry(0.08, 8, 6), mats.glow, [0.26, 0.15, 0]);
    for (const side of [-1, 1]) {
      addMesh(head, new THREE.CylinderGeometry(0.045, 0.055, 0.62, 6), mats.metal, [0.48, 0.13, side * 0.15], [0, 0, Math.PI / 2]);
    }
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0.78, 0.13, 0);
    head.add(this.muzzle);
    this.muzzleGlow = makeMuzzleGlow(world, 0xff392c);
    this.muzzleGlow.position.copy(this.muzzle.position);
    this.muzzleGlow.scale.setScalar(0.65);
    head.add(this.muzzleGlow);
    addMesh(this.body, new THREE.BoxGeometry(0.7, 0.1, 0.86), mats.metal, [0.02, 1.2, 0]);
    this.head = head;
    this.barrels = this.head;
    this.registerMaterials(this.group);
    this.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    this.aimLocal = 0;
  }

  idle(dt, time) {
    this.head.rotation.z = Math.sin(time * 0.8 + this.timeOffset) * 0.06;
  }

  onActivate() {
    this.shootCooldown = rand(0.4, 0.9);
  }

  combat(dt, time, dx) {
    const targetAngle = this.aimLocalAtPlayer();
    this.head.rotation.z = damp(this.head.rotation.z, targetAngle, 7, dt);
    this.group.scale.x = this.facing;
    if (this.aiming <= 0 && this.burstRemaining <= 0) {
      this.shootCooldown -= dt;
      if (this.shootCooldown <= 0 && Math.abs(dx) < 20) this.startAim(this.aimTime);
    }
  }

  fireShot() {
    const muzzle = this.muzzlePosition().clone();
    const target = this.game.player.getHitCenter();
    const dir = new THREE.Vector2(target.x - muzzle.x, target.y - muzzle.y).normalize();
    dir.rotateAround(new THREE.Vector2(), rand(-0.04, 0.04));
    this.game.bullets.spawnEnemyBullet({
      position: muzzle,
      direction: dir,
      speed: 14.5,
      damage: 9,
      color: 0xff5e35,
      size: 0.8,
      kind: "bolt",
    });
    this.game.effects.muzzleFlash(muzzle, dir, 0xff6337, 0.7);
    this.game.audio?.enemyShoot();
  }

  die() {
    this.dead = true;
    this.active = false;
    this.dying = 0.01;
    const pos = new THREE.Vector3(this.x, this.y + 0.9, 0);
    this.game.onEnemyKilled(this, pos);
    this.game.effects.explosion(pos, 0.7, 0xff7333, 0.4);
    this.game.audio?.explosion(0.7);
  }
}

const DEFS = [
  { type: "grunt", x: 13 },
  { type: "grunt", x: 19.5 },
  { type: "drone", x: 24, y: 3.4 },
  { type: "grunt", x: 29.5 },
  { type: "heavy", x: 34.5 },
  { type: "grunt", x: 39, variant: "officer" },
  { type: "turret", x: 44 },
  { type: "grunt", x: 48.5 },
  { type: "drone", x: 53, y: 3.8 },
  { type: "grunt", x: 57.5 },
  { type: "grunt", x: 73.5 },
  { type: "turret", x: 79.5 },
  { type: "grunt", x: 84 },
  { type: "heavy", x: 90 },
  { type: "drone", x: 95, y: 4.2 },
  { type: "grunt", x: 100, variant: "officer" },
  { type: "turret", x: 106 },
  { type: "grunt", x: 110 },
  { type: "grunt", x: 112.5 },
  { type: "heavy", x: 118 },
  { type: "grunt", x: 132.5 },
  { type: "turret", x: 137 },
  { type: "drone", x: 142, y: 3.6 },
  { type: "heavy", x: 147 },
  { type: "grunt", x: 151, variant: "officer" },
  { type: "grunt", x: 154.2 },
];

export class EnemyManager {
  constructor(game) {
    this.game = game;
    this.enemies = [];
  }

  reset() {
    for (const enemy of this.enemies) enemy.dispose();
    this.enemies = [];
    const classes = { grunt: Grunt, heavy: Heavy, drone: Drone, turret: Turret };
    for (const def of DEFS) {
      const Cls = classes[def.type];
      if (!Cls) continue;
      this.enemies.push(new Cls(this.game, def));
    }
  }

  update(dt) {
    for (const enemy of this.enemies) {
      if (enemy.group.parent && enemy.group.visible === false && enemy.dead && enemy.dying <= 0) continue;
      enemy.update(dt, this.game.time);
    }
  }

  get activeEnemies() {
    return this.enemies.filter((e) => !e.dead);
  }

  clearProjectilesAndAttacks() {
    for (const enemy of this.enemies) {
      enemy.aiming = 0;
      enemy.burstRemaining = 0;
      if (enemy.muzzleGlow) enemy.muzzleGlow.visible = false;
    }
  }

  clearArena() {
    for (const enemy of this.enemies) {
      if (enemy.dead || enemy.x < 139) continue;
      enemy.dead = true;
      enemy.dying = 0;
      enemy.active = false;
      enemy.aiming = 0;
      enemy.burstRemaining = 0;
      enemy.group.visible = false;
      this.game.effects?.explosion(
        new THREE.Vector3(enemy.x, enemy.y + 1.0, 0),
        0.55,
        0xff7a3c,
        0.2
      );
    }
  }
}
