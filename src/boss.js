import * as THREE from "three";
import { ARENA } from "./env/common.js";
import { clamp, damp, rand } from "./utils.js";
import { pointSegmentDistance } from "./bullets.js";

const std = (color, roughness = 0.6, metalness = 0.3) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function mesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export class Boss {
  constructor(game) {
    this.game = game;
    this.id = "tyrant07";
    this.group = new THREE.Group();
    this.group.position.set(ARENA.bossX, -8.4, -1.2);
    game.scene.add(this.group);
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.build();
    this.tmp = new THREE.Vector3();
    this.corePos = new THREE.Vector3();
    this.beamStart = new THREE.Vector3();
    this.beamEnd = new THREE.Vector3();
    this.reset();
  }

  build() {
    const world = this.game.world;
    const mats = {
      armor: std(0x33403a, 0.52, 0.5),
      armorLight: std(0x4c5a52, 0.45, 0.58),
      plate: std(0x6b4634, 0.6, 0.36),
      rust: std(0x8b5738, 0.68, 0.28),
      dark: std(0x121b19, 0.42, 0.6),
      metal: std(0x7b8a82, 0.28, 0.82),
      glowRed: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3a2c).multiplyScalar(2.6), toneMapped: false }),
      glowCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb15f).multiplyScalar(2.8), toneMapped: false }),
      glowAmber: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a3c).multiplyScalar(2.2), toneMapped: false }),
    };
    this.mats = mats;
    this.flashMats = [mats.armor, mats.armorLight, mats.plate, mats.rust, mats.dark, mats.metal];
    this.flashMats.forEach((m) => {
      m.emissive = new THREE.Color(0x000000);
      m.emissiveIntensity = 0;
    });

    // Digitigrade legs.
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.92, 3.05, side * -0.18);
      this.body.add(hip);
      mesh(hip, new THREE.BoxGeometry(0.64, 0.7, 0.86), mats.armorLight, [0, -0.12, 0]);
      mesh(hip, new THREE.CylinderGeometry(0.27, 0.34, 0.9, 8), mats.metal, [0, -0.72, 0.06], [0.12, 0, side * 0.08]);
      const knee = new THREE.Group();
      knee.position.set(0, -1.2, 0.12);
      hip.add(knee);
      mesh(knee, new THREE.SphereGeometry(0.32, 10, 8), mats.dark, [0, 0, 0]);
      mesh(knee, new THREE.BoxGeometry(0.38, 0.9, 0.42), mats.plate, [0, -0.5, 0.06], [0.1, 0, 0]);
      mesh(knee, new THREE.BoxGeometry(0.58, 0.42, 0.62), mats.armor, [0.02, -0.95, -0.05]);
      mesh(knee, new THREE.BoxGeometry(0.72, 0.12, 0.78), mats.dark, [0.02, -1.2, 0.04]);
      mesh(knee, new THREE.CylinderGeometry(0.14, 0.18, 1.2, 6), mats.metal, [0, -0.36, 0.28]);
      // Toe claws.
      for (let i = 0; i < 3; i++) {
        mesh(knee, new THREE.ConeGeometry(0.09, 0.34, 5), mats.metal, [0.24 + i * 0.12, -1.22, 0.24], [0, 0, -Math.PI / 2]);
      }
      mesh(knee, new THREE.SphereGeometry(0.26, 8, 6), mats.rust, [0.02, -1.05, 0.31], [0, 0, 0], [1.1, 0.6, 0.6]);
      this.legs.push({ hip, knee, side });
    }

    // Pelvis and torso.
    mesh(this.body, new THREE.BoxGeometry(2.2, 0.86, 1.7), mats.armor, [0, 3.15, 0]);
    mesh(this.body, new THREE.BoxGeometry(1.2, 0.9, 1.2), mats.dark, [0, 3.35, 0.55]);
    mesh(this.body, new THREE.BoxGeometry(2.5, 0.18, 1.8), mats.rust, [0, 3.55, 0]);

    const torso = new THREE.Group();
    torso.position.set(0, 3.25, 0);
    this.body.add(torso);
    this.torso = torso;
    mesh(torso, new THREE.BoxGeometry(2.75, 1.85, 2.2), mats.armor, [0, 1.45, 0]);
    mesh(torso, new THREE.BoxGeometry(2.1, 1.2, 1.2), mats.armorLight, [0, 1.62, 0.8], [0.08, 0, 0]);
    mesh(torso, new THREE.BoxGeometry(2.9, 0.25, 2.3), mats.rust, [0, 2.4, 0]);
    mesh(torso, new THREE.BoxGeometry(2.4, 0.5, 1.2), mats.dark, [0, 0.65, 0.4]);
    for (let i = 0; i < 4; i++) {
      mesh(torso, new THREE.BoxGeometry(0.16, 0.4, 0.12), mats.metal, [-0.9 + i * 0.58, 1.15, 1.26]);
    }
    mesh(torso, new THREE.CylinderGeometry(0.3, 0.3, 0.36, 10), mats.metal, [1.0, 1.2, 1.18], [Math.PI / 2, 0, 0]);
    mesh(torso, new THREE.TorusGeometry(0.3, 0.05, 5, 16), mats.rust, [1.0, 1.2, 1.38], [0, 0, 0]);
    // Shoulder pods and armour.
    for (const side of [-1, 1]) {
      const pod = new THREE.Group();
      pod.position.set(side * 1.55, 2.1, side * 0.12);
      torso.add(pod);
      mesh(pod, new THREE.BoxGeometry(0.86, 0.82, 1.15), mats.plate, [0, 0, 0], [0, 0, side * -0.14]);
      mesh(pod, new THREE.BoxGeometry(0.92, 0.22, 1.22), mats.dark, [0, 0.43, 0]);
      mesh(pod, new THREE.CylinderGeometry(0.18, 0.22, 0.62, 7), mats.metal, [0, 0.72, 0.2]);
      if (side === 1) {
        // Missile pod cells.
        for (let i = 0; i < 4; i++) {
          mesh(pod, new THREE.CylinderGeometry(0.09, 0.09, 0.1, 8), mats.dark, [0.25 - i * 0.16, 0.44, 0.38], [0, 0, 0]);
        }
      }
      this[side === 1 ? "podRight" : "podLeft"] = pod;
    }

    // Head.
    const head = new THREE.Group();
    head.position.set(-0.15, 2.95, 0.12);
    torso.add(head);
    this.head = head;
    mesh(head, new THREE.BoxGeometry(0.9, 0.68, 0.95), mats.armorLight, [0, 0, 0]);
    mesh(head, new THREE.BoxGeometry(0.74, 0.24, 0.5), mats.dark, [-0.1, -0.06, 0.58]);
    mesh(head, new THREE.BoxGeometry(0.5, 0.1, 0.16), mats.glowRed, [-0.34, 0.02, 0.57], [0, 0, -0.06]);
    mesh(head, new THREE.BoxGeometry(0.26, 0.5, 0.26), mats.metal, [0.36, 0.3, -0.18], [0.2, 0, -0.15]);
    mesh(head, new THREE.CylinderGeometry(0.035, 0.05, 0.8, 5), mats.metal, [0.38, 0.76, -0.2], [0.12, 0, -0.1]);
    mesh(head, new THREE.SphereGeometry(0.045, 6, 4), mats.glowRed, [0.46, 1.14, -0.25]);
    mesh(head, new THREE.BoxGeometry(0.9, 0.12, 0.12), mats.rust, [0, 0.4, 0.1]);
    // Antennae / sensor vanes.
    for (const side of [-1, 1]) {
      mesh(head, new THREE.BoxGeometry(0.06, 0.55, 0.3), mats.metal, [side * 0.48, 0.38, 0], [0, side * 0.25, side * 0.2]);
    }

    // Core.
    const coreNode = new THREE.Group();
    coreNode.position.set(-0.5, 1.95, 1.22);
    torso.add(coreNode);
    this.coreNode = coreNode;
    mesh(coreNode, new THREE.CylinderGeometry(0.52, 0.52, 0.3, 12), mats.dark, [0, 0, 0], [Math.PI / 2, 0, 0]);
    mesh(coreNode, new THREE.TorusGeometry(0.46, 0.07, 6, 24), mats.rust, [0, 0, 0.05]);
    const core = mesh(coreNode, new THREE.OctahedronGeometry(0.29, 1), mats.glowCore, [0, 0, 0.12], [0, 0, 0], [1, 1.25, 0.8]);
    this.core = core;
    const coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: world.textures.soft,
        color: 0xffa45c,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    coreGlow.scale.setScalar(2.6);
    coreGlow.position.z = 0.25;
    coreNode.add(coreGlow);
    this.coreGlow = coreGlow;
    const coreLight = new THREE.PointLight(0xff6a32, 10, 22, 2);
    coreLight.position.set(0, 0, 1.2);
    coreNode.add(coreLight);
    this.coreLight = coreLight;

    // Armour shells over the core (retract in phase two).
    this.shells = [];
    for (const side of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(-0.5 + side * 0.48, 1.95, 1.3);
      torso.add(hinge);
      mesh(hinge, new THREE.BoxGeometry(0.46, 1.0, 0.16), mats.plate, [side * 0.18, 0, 0], [0, 0, side * 0.06]);
      mesh(hinge, new THREE.BoxGeometry(0.38, 0.16, 0.2), mats.glowAmber, [side * 0.18, 0.32, 0.08]);
      this.shells.push({ hinge, side, target: 0 });
    }

    // Left siege cannon.
    const gunArm = new THREE.Group();
    gunArm.position.set(-1.85, 1.95, 0.18);
    torso.add(gunArm);
    this.gunArm = gunArm;
    mesh(gunArm, new THREE.SphereGeometry(0.5, 10, 8), mats.dark, [0, 0, 0], [0, 0, 0], [1.1, 0.9, 1]);
    mesh(gunArm, new THREE.BoxGeometry(0.72, 0.62, 0.76), mats.plate, [-0.36, 0.05, 0]);
    mesh(gunArm, new THREE.BoxGeometry(1.1, 0.42, 0.54), mats.armorLight, [-1.0, 0.06, 0]);
    mesh(gunArm, new THREE.CylinderGeometry(0.2, 0.24, 1.25, 8), mats.dark, [-1.65, 0.03, 0], [0, 0, Math.PI / 2]);
    mesh(gunArm, new THREE.CylinderGeometry(0.26, 0.26, 0.16, 10), mats.metal, [-2.2, 0.03, 0], [0, 0, Math.PI / 2]);
    mesh(gunArm, new THREE.BoxGeometry(0.42, 0.32, 0.46), mats.rust, [-0.92, -0.32, 0]);
    mesh(gunArm, new THREE.CylinderGeometry(0.24, 0.24, 0.46, 9), mats.metal, [-0.55, -0.25, 0.28], [Math.PI / 2, 0, 0]);
    mesh(gunArm, new THREE.BoxGeometry(0.5, 0.08, 0.1), mats.glowRed, [-1.38, 0.28, 0.22]);
    const muzzle = new THREE.Object3D();
    muzzle.position.set(-2.35, 0.03, 0.2);
    gunArm.add(muzzle);
    this.muzzle = muzzle;
    const muzzleGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: world.textures.soft,
        color: 0xff7b38,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    muzzleGlow.scale.setScalar(1.1);
    muzzle.add(muzzleGlow);
    this.muzzleGlow = muzzleGlow;

    // Right claw arm.
    const clawArm = new THREE.Group();
    clawArm.position.set(1.8, 1.9, 0.12);
    torso.add(clawArm);
    this.clawArm = clawArm;
    mesh(clawArm, new THREE.SphereGeometry(0.4, 9, 7), mats.dark, [0, 0, 0]);
    mesh(clawArm, new THREE.BoxGeometry(0.5, 0.62, 0.6), mats.plate, [0.22, -0.28, 0], [0, 0, -0.22]);
    mesh(clawArm, new THREE.BoxGeometry(0.44, 0.7, 0.48), mats.armorLight, [0.42, -0.78, 0.05], [0, 0, 0.08]);
    for (let i = 0; i < 3; i++) {
      mesh(clawArm, new THREE.BoxGeometry(0.12, 0.55, 0.14), mats.metal, [0.28 + i * 0.16, -1.18, 0.05], [0.18, 0, (i - 1) * 0.26]);
      mesh(clawArm, new THREE.ConeGeometry(0.06, 0.22, 5), mats.metal, [0.3 + i * 0.16, -1.5, 0.08], [0, 0, (i - 1) * 0.3 + Math.PI]);
    }

    // Exhaust stacks.
    this.flames = [];
    for (const side of [-1, 1]) {
      mesh(torso, new THREE.CylinderGeometry(0.15, 0.2, 0.95, 7), mats.rust, [side * 0.9, 2.1, -1.15], [0.12, 0, side * 0.12]);
      const flame = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: world.textures.flame,
          color: 0xff9b4a,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      flame.position.set(side * 0.9, 2.82, -1.18);
      flame.scale.set(0.4, 1.1, 1);
      torso.add(flame);
      this.flames.push({ sprite: flame, phase: rand(0, 9) });
    }

    // Cables and hydraulic lines.
    for (let i = 0; i < 5; i++) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.2 + i * 0.55, 2.7, -0.8),
        new THREE.Vector3(-1.35 + i * 0.6, 1.8, -1.02),
        new THREE.Vector3(-0.9 + i * 0.55, 0.9, -0.92),
        new THREE.Vector3(-0.5 + i * 0.5, 0.3, -0.75),
      ]);
      mesh(torso, new THREE.TubeGeometry(curve, 14, 0.035, 4, false), mats.dark);
    }

    // Hazard labels.
    const hazardMat = new THREE.MeshBasicMaterial({ map: world.textures.hazard, color: 0xc9b37b, toneMapped: false });
    const stripe1 = mesh(torso, new THREE.PlaneGeometry(1.35, 0.22), hazardMat, [0, 0.76, 1.24]);
    stripe1.rotation.z = 0.04;
    const stripe2 = mesh(this.body, new THREE.PlaneGeometry(1.1, 0.18), hazardMat, [0.6, 3.4, 0.92]);
    stripe2.rotation.z = -0.08;

    this.eyeLight = new THREE.PointLight(0xff352c, 3, 10, 2);
    this.eyeLight.position.set(-0.4, 5.9, 1.0);
    this.body.add(this.eyeLight);

    // Cinematic key and rim lights so the mech reads against the dark arena.
    this.keyLight = new THREE.PointLight(0xffa878, 55, 20, 2);
    this.keyLight.position.set(-3.0, 5.8, 4.6);
    this.body.add(this.keyLight);
    this.rimLight = new THREE.PointLight(0x8be6ee, 38, 18, 2);
    this.rimLight.position.set(3.4, 7.2, 3.8);
    this.body.add(this.rimLight);

    this.group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // Beam and telegraph geometry.
    const beamMat = new THREE.MeshBasicMaterial({
      map: world.textures.soft,
      color: 0xffc26e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), beamMat);
    this.beam.visible = false;
    this.beam.renderOrder = 9;
    this.game.scene.add(this.beam);
    const teleMat = new THREE.MeshBasicMaterial({
      map: world.textures.soft,
      color: 0xff5a3c,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.telegraph = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), teleMat);
    this.telegraph.visible = false;
    this.telegraph.renderOrder = 9;
    this.game.scene.add(this.telegraph);
  }

  reset() {
    this.maxHealth = 3000;
    this.health = this.maxHealth;
    this.active = false;
    this.hittable = false;
    this.state = "dormant";
    this.phase = 1;
    this.introTime = 0;
    this.phaseTimer = 0;
    this.deathTimer = 0;
    this.explosionTimer = 0;
    this.notified = false;
    this.hitFlash = 0;
    this.cooldown = 0;
    this.attack = null;
    this.lastAttack = "";
    this.beamState = null;
    this.waves = [];
    this.podOpen = 0;
    this.group.visible = true;
    this.group.position.set(ARENA.bossX, -8.4, -1.2);
    this.body.rotation.set(0, 0, 0);
    this.flashMats?.forEach((m) => {
      m.emissive.setHex(0x000000);
      m.emissiveIntensity = 0;
    });
    this.coreLight.intensity = 0.25;
    this.eyeLight.intensity = 0.5;
    this.muzzleGlow.material.opacity = 0;
    this.hideBeam();
    this.clearWaves();
    this.shells?.forEach((s) => {
      s.target = 0;
      s.hinge.rotation.y = 0;
    });
    this.gunArm.rotation.z = 0.16;
    this.clawArm.rotation.z = 0;
    this.mats.glowCore.color.setHex(0xffb15f).multiplyScalar(2.4);
    this.game.ui?.hideBoss();
  }

  begin() {
    if (this.active) return;
    this.active = true;
    this.hittable = false;
    this.state = "intro";
    this.introTime = 0;
    this.introDust = false;
    this.health = this.maxHealth;
    this.group.visible = true;
    this.group.position.set(ARENA.bossX, -8.4, -1.2);
    this.game.audio?.bossRoar();
    this.game.ui?.updateBoss(this.health, this.maxHealth, this.phase);
    this.game.ui?.showBoss();
    this.game.ui?.setBossPhase("PHASE I");
  }

  getHitBoxes() {
    const gx = this.group.position.x;
    const gy = this.group.position.y;
    return [
      { id: "core", x: gx - 0.65, y: gy + 4.0, w: 2.4, h: 2.0, mult: 2.2, core: true },
      { id: "head", x: gx - 0.45, y: gy + 6.05, w: 1.3, h: 0.92, mult: 1.7 },
      { id: "body", x: gx - 1.35, y: gy + 2.7, w: 2.7, h: 1.3, mult: 0.7 },
      { id: "cannon", x: gx - 3.0, y: gy + 4.8, w: 1.5, h: 0.7, mult: 0.5 },
      { id: "legs", x: gx - 1.15, y: gy + 0.2, w: 2.3, h: 2.5, mult: 0.45 },
    ];
  }

  coreWorldPosition(out = this.corePos) {
    this.coreNode.getWorldPosition(out);
    return out;
  }

  cannonWorldPosition(out = this.tmp) {
    this.muzzle.getWorldPosition(out);
    return out;
  }

  takeHit(damage, hitPos, box, direction) {
    if (!this.active || !this.hittable || this.state === "dying" || this.state === "dead") {
      return { hit: false };
    }
    const mult = box?.mult ?? 0.7;
    const amount = damage * mult;
    this.health = Math.max(0, this.health - amount);
    this.hitFlash = Math.min(1, this.hitFlash + 0.3);
    this.game.stats.hits++;
    this.game.effects.enemyHit(hitPos, direction, true);
    if (box?.core) {
      this.coreHitFlash = 1;
      this.game.effects.spawnSprite({
        pos: hitPos,
        color: 0xffd9a0,
        scale: 0.7,
        grow: 2.1,
        life: 0.16,
        alpha: 0.9,
      });
      this.game.audio?.impact();
    } else {
      this.game.audio?.impact();
    }
    this.game.ui?.updateBoss(this.health, this.maxHealth, this.phase);
    if (this.health <= 0) {
      this.die();
    } else if (this.phase === 1 && this.health <= this.maxHealth * 0.52) {
      this.startPhaseShift();
    }
    return { hit: true, killed: this.health <= 0, amount, weakpoint: !!box?.core };
  }

  takeExplosion(amount, pos, radius) {
    if (!this.active || !this.hittable) return;
    const dx = pos.x - this.group.position.x;
    if (Math.abs(dx) > radius + 2.4) return;
    const body = this.getHitBoxes().find((b) => b.id === "body");
    const hitPos = new THREE.Vector3(this.group.position.x - 0.5, this.group.position.y + 4.2, 0.4);
    this.takeHit(amount, hitPos, body, new THREE.Vector2(-Math.sign(dx) || -1, 0.2));
    this.game.effects.explosion(hitPos, 0.45, 0xff7838, 0.15);
  }

  startPhaseShift() {
    this.phase = 2;
    this.state = "phaseShift";
    this.phaseTimer = 0;
    this.hittable = false;
    this.attack = null;
    this.hideBeam();
    this.game.audio?.phaseShift();
    this.game.audio?.bossRoar();
    this.game.shake.add(0.9);
    this.game.ui?.setBossPhase("PHASE II");
    this.game.ui?.showToast("装甲脱落", "核心暴露 · 火力升级", "danger");
    this.coreHitFlash = 1;
    this.game.effects.explosion(new THREE.Vector3(this.group.position.x - 0.5, 5.2, 0.4), 1.3, 0xffb45c, 0.6);
    for (const shell of this.shells) shell.target = shell.side * 1.15;
  }

  die() {
    if (this.state === "dying" || this.state === "dead") return;
    this.state = "dying";
    this.hittable = false;
    this.attack = null;
    this.deathTimer = 0;
    this.explosionTimer = 0;
    this.hideBeam();
    this.clearWaves();
    this.game.audio?.explosion(1.6);
    this.game.audio?.bossRoar();
    this.game.shake.add(1.3);
    this.game.slowmo = Math.max(this.game.slowmo, 0.65);
    this.game.ui?.setBossPhase("CORE FAILURE");
  }

  hideBeam() {
    this.beam.visible = false;
    this.telegraph.visible = false;
    this.beam.material.opacity = 0;
    this.telegraph.material.opacity = 0;
    if (this.beamState) this.beamState = null;
  }

  setLineMesh(mesh, start, end, width, opacity, color) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    mesh.position.set((start.x + end.x) * 0.5, (start.y + end.y) * 0.5, 0.62);
    mesh.rotation.z = Math.atan2(dy, dx);
    mesh.scale.set(length, width, 1);
    mesh.material.opacity = opacity;
    if (color !== undefined) mesh.material.color.set(color);
    mesh.visible = opacity > 0.001;
  }

  aimAngleToPlayer() {
    const player = this.game.player;
    const shoulderY = this.group.position.y + 5.2;
    const tx = player.x;
    const ty = player.getHitCenter().y;
    return clamp(Math.atan2(-(ty - shoulderY), -(tx - (this.group.position.x - 1.85))), -0.55, 0.6);
  }

  chooseAttack() {
    const pool =
      this.phase === 1
        ? ["volley", "missiles", "slam", "volley"]
        : ["beam", "volley", "missiles", "slam", "beam", "volley"];
    let name = pool[Math.floor(Math.random() * pool.length)];
    if (name === this.lastAttack && Math.random() < 0.6) {
      name = pool[(pool.indexOf(name) + 1) % pool.length];
    }
    this.lastAttack = name;
    const phase2 = this.phase === 2;
    if (name === "volley") {
      this.attack = { name, t: 0, duration: phase2 ? 1.55 : 1.8, shots: phase2 ? 5 : 4, marks: 0, interval: phase2 ? 0.15 : 0.19 };
    } else if (name === "missiles") {
      this.attack = { name, t: 0, duration: 1.9, shots: phase2 ? 4 : 3, marks: 0, interval: 0.33 };
    } else if (name === "slam") {
      this.attack = { name, t: 0, duration: phase2 ? 1.55 : 1.8, impacted: 0, impactAt: phase2 ? 0.72 : 0.9 };
    } else {
      this.attack = {
        name,
        t: 0,
        duration: phase2 ? 2.15 : 2.55,
        fireAt: phase2 ? 1.0 : 1.3,
        activeFor: phase2 ? 0.62 : 0.72,
        fired: 0,
      };
    }
    this.cooldown = 0;
  }

  fireCannon() {
    const player = this.game.player;
    const muzzle = this.cannonWorldPosition().clone();
    const target = player.getHitCenter();
    const dir = new THREE.Vector2(target.x - muzzle.x, target.y - muzzle.y).normalize();
    dir.rotateAround(new THREE.Vector2(), rand(-0.045, 0.045));
    this.game.bullets.spawnEnemyBullet({
      position: muzzle,
      direction: dir,
      speed: this.phase === 2 ? 17.5 : 15.5,
      damage: this.phase === 2 ? 14 : 12,
      color: 0xff7a3c,
      core: 0xfff0c0,
      size: 1.25,
      kind: "bolt",
    });
    this.game.effects.muzzleFlash(muzzle, dir, 0xff8a45, 2.2);
    this.game.audio?.enemyShoot();
    this.game.shake.add(0.05);
    this.muzzleGlow.material.opacity = 1;
    this.attack.recoil = 0.18;
  }

  fireMissiles() {
    const player = this.game.player;
    const phase2 = this.phase === 2;
    const offsets = phase2 ? [-0.15, 0.2] : [0.05];
    for (const zOff of offsets) {
      const start = new THREE.Vector3(this.group.position.x + 1.8, this.group.position.y + 5.85, 0.2 + zOff);
      const target = player.getHitCenter();
      const dir = new THREE.Vector2(target.x - start.x, target.y + 1.8 - start.y).normalize();
      this.game.bullets.spawnEnemyBullet({
        position: start,
        direction: dir,
        speed: 8.2,
        damage: 20,
        color: 0xff9a45,
        core: 0xfff0c0,
        size: 1.5,
        kind: "rocket",
        homing: 1.15,
        explodeRadius: 2.1,
        life: 4.4,
      });
      this.game.effects.muzzleFlash(start, dir, 0xff8e42, 1.1);
      this.game.effects.explosion(start, 0.3, 0xff7a38, 0.05);
    }
    this.game.audio?.heavyShoot();
    this.podOpen = 1;
    this.game.shake.add(0.12);
  }

  spawnWave(dir) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.game.world.textures.soft,
        color: 0xff9a4c,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sprite.position.set(this.group.position.x - 1.2, 0.42, 0.5);
    sprite.scale.set(2.6, 1.1, 1);
    this.game.scene.add(sprite);
    this.waves.push({ sprite, x: this.group.position.x - 1.2, dir, age: 0, life: 1.35, hit: false });
    for (let i = 0; i < 10; i++) {
      this.game.effects.sparks.spawn({
        x: sprite.position.x + rand(-0.4, 0.4),
        y: 0.1,
        z: rand(-0.2, 0.2),
        vx: dir * rand(3, 9),
        vy: rand(2, 7),
        life: rand(0.2, 0.5),
        size: rand(0.05, 0.14),
        color: i % 3 === 0 ? 0xffe2a0 : 0xff7a34,
        gravity: 16,
        drag: 1.4,
        floor: 0.03,
        bounce: 0.3,
      });
    }
  }

  updateWaves(dt) {
    const player = this.game.player;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i];
      wave.age += dt;
      wave.x += wave.dir * 10.5 * dt;
      const t = wave.age / wave.life;
      wave.sprite.position.x = wave.x;
      wave.sprite.scale.set(2.4 + t * 2.2, 1.0 - t * 0.3, 1);
      wave.sprite.material.opacity = (1 - t) * 0.8;
      if (!wave.hit && player.grounded && player.y < 0.5 && Math.abs(player.x - wave.x) < 0.7) {
        wave.hit = true;
        player.takeDamage(16, this.group.position.x, 0);
        this.game.shake.add(0.32);
      }
      if (wave.age > wave.life) {
        this.game.scene.remove(wave.sprite);
        wave.sprite.material.dispose();
        this.waves.splice(i, 1);
      }
    }
  }

  clearWaves() {
    for (const wave of this.waves ?? []) {
      this.game.scene.remove(wave.sprite);
      wave.sprite.material.dispose();
    }
    this.waves = [];
  }

  updateBeam(dt) {
    const a = this.attack;
    if (!a || a.name !== "beam") return;
    const player = this.game.player;
    const phase2 = this.phase === 2;
    if (a.fired === 0) {
      const start = this.coreWorldPosition().clone();
      const target = player.getHitCenter();
      const dir = new THREE.Vector3(target.x - start.x, target.y - start.y, 0).normalize();
      const end = start.clone().addScaledVector(dir, 30);
      // Keep the telegraph on screen even while the player moves.
      this.setLineMesh(this.telegraph, start, end, 0.12 + Math.min(0.16, a.t * 0.14), 0.14 + Math.min(0.3, a.t * 0.22), 0xff6a44);
      this.beamStart.copy(start);
      this.beamEnd.copy(end);
      this.coreGlow.material.opacity = 0.7 + Math.min(0.3, a.t * 0.25);
      this.core.scale.set(1 + a.t * 0.2, 1.25 + a.t * 0.3, 0.8);
      this.coreLight.intensity = 10 + a.t * 12;
      return;
    }
    const activeT = a.t - a.fireAt;
    if (activeT >= 0 && activeT <= a.activeFor) {
      const start = this.beamStart;
      const end = this.beamEnd;
      const flicker = 0.85 + Math.sin(this.game.time * 55) * 0.12;
      this.setLineMesh(this.beam, start, end, (phase2 ? 0.62 : 0.5) * flicker, 0.95, 0xffc06a);
      this.telegraph.visible = false;
      this.coreGlow.material.opacity = 1;
      this.coreLight.intensity = 25;
      const center = player.getHitCenter();
      const dist = pointSegmentDistance(center.x, center.y, start.x, start.y, end.x, end.y);
      if (dist < (phase2 ? 0.75 : 0.65)) {
        player.takeDamage(phase2 ? 19 : 16, this.group.position.x, 3.4);
        this.game.effects.sparkBurst?.(center, 0xffb066, 8);
        this.game.shake.add(0.18);
      }
      if (activeT < dt) {
        this.game.audio?.alarm();
        this.game.shake.add(0.32);
      }
    } else {
      this.beam.visible = false;
      this.core.scale.set(1, 1.25, 0.8);
    }
    if (a.t >= a.duration) {
      this.hideBeam();
      this.attack = null;
      this.cooldown = this.phase === 2 ? rand(0.7, 1.05) : rand(1.0, 1.45);
      this.core.scale.set(1, 1.25, 0.8);
    }
  }

  updateAttack(dt) {
    const a = this.attack;
    if (!a) return;
    a.t += dt;
    const player = this.game.player;

    if (a.name === "volley") {
      if (a.t < 0.62) {
        this.gunArm.rotation.z = damp(this.gunArm.rotation.z, this.aimAngleToPlayer(), 10, dt);
        this.muzzleGlow.material.opacity = Math.max(0.12, (a.t / 0.62) * 0.5);
      }
      if (a.marks < a.shots && a.t >= 0.54 + a.marks * a.interval) {
        this.fireCannon();
        a.marks++;
      }
      if (a.t >= a.duration) {
        this.attack = null;
        this.cooldown = this.phase === 2 ? rand(0.65, 1.0) : rand(0.95, 1.35);
        this.muzzleGlow.material.opacity = 0;
      }
    } else if (a.name === "missiles") {
      this.podOpen = 1;
      if (a.marks < a.shots && a.t >= 0.28 + a.marks * a.interval) {
        this.fireMissiles();
        a.marks++;
      }
      if (a.t >= a.duration) {
        this.attack = null;
        this.cooldown = this.phase === 2 ? rand(0.75, 1.0) : rand(1.15, 1.5);
        this.podOpen = 0;
      }
    } else if (a.name === "slam") {
      this.clawArm.rotation.z = damp(this.clawArm.rotation.z, a.t < 0.45 ? -0.9 : a.t < a.impactAt ? 0.8 : 0.1, 12, dt);
      if (!a.impacted && a.t >= a.impactAt) {
        a.impacted = 1;
        const px = this.group.position.x - 1.6;
        this.game.effects.explosion(new THREE.Vector3(px, 0.35, 0.4), 1.25, 0xff8c45, 0.7);
        this.game.effects.spawnDecal?.(px, 0.6, 2.4);
        this.game.audio?.shockwave();
        this.game.shake.add(0.9);
        this.spawnWave(-1);
        if (this.phase === 2) this.spawnWave(1);
        if (Math.abs(player.x - px) < 2.4 && player.y < 0.9) {
          player.takeDamage(18, px, 0);
        }
      }
      if (a.t >= a.duration) {
        this.attack = null;
        this.cooldown = this.phase === 2 ? rand(0.7, 1.0) : rand(1.0, 1.35);
      }
    } else if (a.name === "beam") {
      if (a.t >= a.fireAt && a.fired === 0) {
        a.fired = 1;
        this.game.audio?.shockwave();
        this.game.shake.add(0.55);
        this.game.effects.spawnSprite({
          pos: this.coreWorldPosition(),
          color: 0xffe4ad,
          scale: 1.2,
          grow: 4,
          life: 0.28,
          alpha: 1,
        });
      }
      this.updateBeam(dt);
    }
  }

  update(dt, time) {
    if (!this.group.visible) return;
    // Ambient core and exhaust animation.
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
    this.coreGlow.material.opacity = damp(
      this.coreGlow.material.opacity,
      this.state === "dormant" ? 0.18 : 0.58 + pulse * 0.32,
      4,
      dt
    );
    this.coreGlow.scale.setScalar(2.2 + pulse * 0.55 + (this.coreHitFlash ?? 0) * 1.4);
    this.coreLight.intensity = damp(
      this.coreLight.intensity,
      this.state === "dormant" ? 0.4 : this.state === "intro" ? 12 : 9 + pulse * 4 + (this.coreHitFlash ?? 0) * 8,
      3,
      dt
    );
    this.eyeLight.intensity = this.state === "dormant" ? 0.4 : 2.2 + Math.sin(time * 5.2) * 0.6;
    this.mats.glowRed.color.setHex(0xff3a2c).multiplyScalar(this.state === "dormant" ? 0.7 : 2.1 + pulse * 0.8);
    for (const f of this.flames) {
      const flicker = 0.8 + Math.sin(time * 13 + f.phase) * 0.18 + Math.sin(time * 27 + f.phase * 2) * 0.08;
      f.sprite.scale.set(0.34 * flicker, 0.95 * flicker, 1);
      f.sprite.material.opacity = (this.state === "dormant" ? 0.12 : 0.4) * flicker;
    }
    this.hitFlash = Math.max(0, this.hitFlash - dt * 7.5);
    this.coreHitFlash = Math.max(0, (this.coreHitFlash ?? 0) - dt * 4);
    for (const mat of this.flashMats) {
      mat.emissive.setRGB(this.hitFlash * 0.62, this.hitFlash * 0.18, this.hitFlash * 0.04);
      mat.emissiveIntensity = this.hitFlash * 1.1;
    }
    this.muzzleGlow.material.opacity = Math.max(0, this.muzzleGlow.material.opacity - dt * 6);
    this.podOpen = damp(this.podOpen, this.attack?.name === "missiles" ? 1 : 0, 8, dt);
    this.podRight.rotation.x = damp(this.podRight.rotation.x, -this.podOpen * 0.7, 9, dt);
    for (const shell of this.shells) {
      shell.hinge.rotation.y = damp(shell.hinge.rotation.y, shell.target, 4.5, dt);
    }

    if (this.state === "dormant") {
      this.group.position.y = -8.4;
      return;
    }

    if (this.state === "intro") {
      this.introTime += dt;
      const t = clamp(this.introTime / 2.25, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      this.group.position.y = -8.4 + ease * 8.4;
      this.game.shake.add(dt * (t > 0.12 && t < 0.95 ? 0.32 : 0.05));
      if (t > 0.16 && !this.introDust) {
        this.introDust = true;
        this.game.effects.landingDust(new THREE.Vector3(this.group.position.x - 1.2, 0, 0));
        this.game.effects.explosion(new THREE.Vector3(this.group.position.x - 1.4, 0.4, 0.4), 0.7, 0xff7d3c, 0.25);
      }
      this.body.rotation.z = Math.sin(this.introTime * 2.4) * 0.01;
      if (this.introTime >= 2.25) {
        this.group.position.y = 0;
        this.state = "combat";
        this.hittable = true;
        this.cooldown = 1.8;
        this.game.shake.add(0.7);
        this.game.effects.explosion(new THREE.Vector3(this.group.position.x - 1.6, 0.5, 0.5), 0.9, 0xff8f45, 0.4);
        this.game.ui?.setBossPhase("PHASE I");
      }
      return;
    }

    if (this.state === "phaseShift") {
      this.phaseTimer += dt;
      this.group.position.x = ARENA.bossX + Math.sin(this.phaseTimer * 43) * 0.06;
      this.group.position.y = Math.sin(this.phaseTimer * 31) * 0.04;
      this.body.rotation.z = Math.sin(this.phaseTimer * 12) * 0.03;
      this.coreLight.intensity = 18 + Math.sin(this.phaseTimer * 20) * 8;
      if (this.phaseTimer >= 1.4) {
        this.state = "combat";
        this.hittable = true;
        this.group.position.x = ARENA.bossX;
        this.group.position.y = 0;
        this.cooldown = 0.85;
        this.game.effects.explosion(new THREE.Vector3(this.group.position.x - 0.8, 4.5, 0.4), 1.1, 0xffb05e, 0.5);
        this.game.shake.add(0.5);
      }
      return;
    }

    if (this.state === "dying") {
      this.deathTimer += dt;
      this.explosionTimer -= dt;
      this.body.rotation.z = Math.sin(this.deathTimer * 17) * 0.035;
      this.group.position.x = ARENA.bossX + Math.sin(this.deathTimer * 23) * 0.12;
      this.coreLight.intensity = 20 + Math.sin(this.deathTimer * 40) * 12;
      this.coreGlow.material.opacity = 1;
      if (this.explosionTimer <= 0) {
        this.explosionTimer = 0.16;
        const ex = this.group.position.x + rand(-2.4, 2.4);
        const ey = this.group.position.y + rand(0.8, 6.6);
        this.game.effects.explosion(new THREE.Vector3(ex, ey, rand(-0.6, 0.8)), rand(0.8, 1.5), 0xff7a36, 0.35);
        this.game.audio?.explosion(0.8);
        this.game.shake.add(0.25);
      }
      if (this.deathTimer >= 3.1 && !this.notified) {
        this.notified = true;
        this.group.visible = false;
        this.game.onBossDefeated();
      }
      return;
    }

    if (this.state !== "combat") return;

    this.group.position.x = damp(this.group.position.x, ARENA.bossX + Math.sin(time * 0.45) * 1.2, 1.2, dt);
    this.group.position.y = Math.sin(time * 1.1) * 0.025;
    this.body.rotation.z = Math.sin(time * 0.9) * 0.012;
    this.torso.rotation.z = Math.sin(time * 0.7) * 0.015;
    for (let i = 0; i < this.legs.length; i++) {
      const leg = this.legs[i];
      leg.knee.rotation.z = Math.sin(time * 1.1 + i * Math.PI) * 0.02;
    }
    const playerAngle = this.aimAngleToPlayer();
    if (!this.attack || this.attack.name !== "volley" || this.attack.marks >= this.attack.shots) {
      this.gunArm.rotation.z = damp(this.gunArm.rotation.z, playerAngle, 3.5, dt);
    }
    if (!this.attack || this.attack.name !== "slam") {
      this.clawArm.rotation.z = damp(this.clawArm.rotation.z, Math.sin(time * 0.8) * 0.04, 4, dt);
    }
    this.eyeLight.position.x = -0.4;
    this.updateWaves(dt);
    if (this.cooldown > 0) this.cooldown -= dt;
    if (!this.attack && this.cooldown <= 0) {
      this.chooseAttack();
    }
    if (this.attack) this.updateAttack(dt);
  }
}
