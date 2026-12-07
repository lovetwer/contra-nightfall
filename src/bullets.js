import * as THREE from "three";
import { clamp, rand } from "./utils.js";

const _dir = new THREE.Vector2();
const _hit = new THREE.Vector3();
const _dir3 = new THREE.Vector3();

function segmentAABB(x0, y0, x1, y1, minX, minY, maxX, maxY) {
  let tmin = 0;
  let tmax = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const axes = [
    [x0, dx, minX, maxX],
    [y0, dy, minY, maxY],
  ];
  for (const [p, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-7) {
      if (p < lo || p > hi) return null;
      continue;
    }
    let t1 = (lo - p) / d;
    let t2 = (hi - p) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
  t = clamp(t, 0, 1);
  const x = ax + abx * t;
  const y = ay + aby * t;
  return Math.hypot(px - x, py - y);
}

export class ProjectileSystem {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.playerBullets = [];
    this.enemyBullets = [];
    this.grenades = [];
    this.waves = [];
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.sphereGeo = new THREE.SphereGeometry(1, 8, 6);
    this.rocketGeo = new THREE.CylinderGeometry(0.1, 0.15, 0.72, 7);
    this.rocketGeo.rotateZ(-Math.PI / 2);
    this.rocketNoseGeo = new THREE.ConeGeometry(0.1, 0.25, 7);
    this.rocketNoseGeo.rotateZ(-Math.PI / 2);
    this.boltGeo = new THREE.PlaneGeometry(1, 1);
    this.mats = new Map();
    this.coreMats = new Map();
    this.tmpBox = { x: 0, y: 0, w: 0, h: 0, mult: 1 };
    this._color = new THREE.Color();
  }

  glowMaterial(color) {
    const key = color >>> 0;
    let mat = this.mats.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: this.game.world.textures.soft,
        color,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      this.mats.set(key, mat);
    }
    return mat;
  }

  coreMaterial(color) {
    const key = color >>> 0;
    let mat = this.coreMats.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
      this.coreMats.set(key, mat);
    }
    return mat;
  }

  makeBulletGroup(kind, color, coreColor, size, weapon) {
    const group = new THREE.Group();
    const glow = new THREE.Mesh(this.boltGeo, this.glowMaterial(color));
    if (kind === "rocket") {
      const body = new THREE.Mesh(this.rocketGeo, this.coreMaterial(0x7b8580));
      const nose = new THREE.Mesh(this.rocketNoseGeo, this.coreMaterial(color));
      nose.position.x = 0.47;
      group.add(body, nose);
      const flame = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.game.world.textures.soft,
          color: 0xffb45a,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      flame.position.x = -0.55;
      flame.scale.setScalar(0.55 * size);
      group.add(flame);
      group.userData.flame = flame;
    } else if (kind === "orb") {
      const orb = new THREE.Mesh(this.sphereGeo, this.coreMaterial(coreColor));
      orb.scale.setScalar(0.18 * size);
      const shell = new THREE.Mesh(this.sphereGeo, this.glowMaterial(color));
      shell.scale.setScalar(0.38 * size);
      group.add(orb, shell);
      glow.visible = false;
    } else {
      const isLaser = weapon === "laser";
      const length = (isLaser ? 2.3 : 1.35) * size;
      const height = (weapon === "flame" ? 0.42 : 0.15) * size;
      glow.scale.set(length, height, 1);
      const core = new THREE.Mesh(this.sphereGeo, this.coreMaterial(coreColor));
      core.scale.setScalar(0.065 * size);
      group.add(glow, core);
    }
    return group;
  }

  spawnPlayerBullet(opts) {
    const angle = Math.atan2(opts.direction.y, opts.direction.x);
    const group = this.makeBulletGroup("bolt", opts.color, opts.core ?? 0xffffff, opts.size ?? 1, opts.weapon);
    group.position.copy(opts.position);
    group.rotation.z = angle;
    this.scene.add(group);
    const bullet = {
      group,
      x: opts.position.x,
      y: opts.position.y,
      vx: Math.cos(angle) * opts.speed,
      vy: Math.sin(angle) * opts.speed,
      speed: opts.speed,
      damage: opts.damage,
      life: opts.life ?? 1.2,
      maxLife: opts.life ?? 1.2,
      size: opts.size ?? 1,
      color: opts.color,
      core: opts.core ?? 0xffffff,
      weapon: opts.weapon ?? "rifle",
      pierce: opts.pierce ?? 0,
      hits: new Set(),
      trailTimer: 0,
      dead: false,
      kind: "player",
    };
    this.playerBullets.push(bullet);
    return bullet;
  }

  spawnEnemyBullet(opts) {
    const dir = opts.direction.clone().normalize();
    const angle = Math.atan2(dir.y, dir.x);
    const kind = opts.kind ?? "bolt";
    const size = opts.size ?? 1;
    const color = opts.color ?? 0xff5a3c;
    const group = this.makeBulletGroup(kind === "rocket" ? "rocket" : "bolt", color, opts.core ?? 0xfff0b0, size, opts.weapon);
    group.position.copy(opts.position);
    group.rotation.z = angle;
    this.scene.add(group);
    const bullet = {
      group,
      x: opts.position.x,
      y: opts.position.y,
      vx: dir.x * opts.speed,
      vy: dir.y * opts.speed,
      speed: opts.speed,
      damage: opts.damage ?? 10,
      life: opts.life ?? 4.2,
      maxLife: opts.life ?? 4.2,
      size,
      color,
      kind,
      homing: opts.homing ?? 0,
      explodeRadius: opts.explodeRadius ?? 1.7,
      trailTimer: 0,
      dead: false,
      fromX: opts.position.x,
    };
    this.enemyBullets.push(bullet);
    return bullet;
  }

  spawnGrenade(position, velocity) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.28, 9),
      new THREE.MeshStandardMaterial({ color: 0x39413a, roughness: 0.5, metalness: 0.55 })
    );
    body.rotation.z = Math.PI / 2;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.018, 4, 12),
      this.coreMaterial(0xd8b26a)
    );
    band.rotation.y = Math.PI / 2;
    const cap = new THREE.Mesh(this.sphereGeo, this.coreMaterial(0xffb45a));
    cap.scale.setScalar(0.035);
    cap.position.x = 0.16;
    group.add(body, band, cap);
    group.position.copy(position);
    this.scene.add(group);
    const grenade = {
      group,
      pos: new THREE.Vector3().copy(position),
      vel: new THREE.Vector3().copy(velocity),
      fuse: 1.55,
      spin: rand(-9, 9),
      dead: false,
      trailTimer: 0,
    };
    this.grenades.push(grenade);
    return grenade;
  }

  enemyTargets() {
    const list = [];
    for (const enemy of this.game.enemies?.enemies ?? []) {
      if (enemy.dead || !enemy.group.parent) continue;
      const y = enemy.y + enemy.hitOffsetY;
      list.push({
        type: "enemy",
        enemy,
        minX: enemy.x - enemy.hitW * 0.5,
        minY: y,
        maxX: enemy.x + enemy.hitW * 0.5,
        maxY: y + enemy.hitH,
      });
    }
    for (const prop of this.game.world?.props ?? []) {
      if (!prop.alive) continue;
      list.push({
        type: "prop",
        prop,
        minX: prop.x - prop.w * 0.5,
        minY: 0,
        maxX: prop.x + prop.w * 0.5,
        maxY: prop.h,
      });
    }
    const boss = this.game.boss;
    if (boss && boss.active && boss.hittable) {
      for (const box of boss.getHitBoxes()) {
        list.push({
          type: "boss",
          boss,
          box,
          minX: box.x - box.w * 0.5,
          minY: box.y,
          maxX: box.x + box.w * 0.5,
          maxY: box.y + box.h,
        });
      }
    }
    return list;
  }

  updatePlayerBullets(dt) {
    const targets = this.enemyTargets();
    for (const bullet of this.playerBullets) {
      if (bullet.dead) continue;
      const ox = bullet.x;
      const oy = bullet.y;
      const nx = ox + bullet.vx * dt;
      const ny = oy + bullet.vy * dt;
      const hits = [];
      for (const target of targets) {
        const t = segmentAABB(ox, oy, nx, ny, target.minX, target.minY, target.maxX, target.maxY);
        if (t !== null && t >= 0 && t <= 1) {
          hits.push({ t, target });
        }
      }
      hits.sort((a, b) => a.t - b.t);
      for (const { t, target } of hits) {
        if (bullet.dead) break;
        // The exposed core sits behind the abdomen plating. If the shot's
        // flight path reaches the core, let it pass the body box instead of
        // stopping there, so aiming at the glowing weak point is rewarded.
        if (target.type === "boss" && target.box.id === "body") {
          const core = target.boss.getHitBoxes().find((b) => b.core);
          const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
          const reach = 14;
          if (core) {
            const ct = segmentAABB(
              ox,
              oy,
              ox + (bullet.vx / speed) * reach,
              oy + (bullet.vy / speed) * reach,
              core.x - core.w * 0.5,
              core.y,
              core.x + core.w * 0.5,
              core.y + core.h
            );
            if (ct !== null) continue;
          }
        }
        const key =
          target.type === "boss"
            ? target.boss.id + ":" + target.box.id
            : target.type === "enemy"
              ? target.enemy
              : target.prop;
        if (bullet.hits.has(key)) continue;
        bullet.hits.add(key);
        const hx = ox + (nx - ox) * t;
        const hy = oy + (ny - oy) * t;
        _hit.set(hx, hy, 0.12);
        _dir.set(bullet.vx, bullet.vy).normalize();
        const impact = { direction: _dir.clone(), weapon: bullet.weapon };
        if (target.type === "enemy") {
          target.enemy.takeHit(bullet.damage, _hit, impact);
          this.game.effects.enemyHit(_hit, _dir, target.enemy.armored);
        } else if (target.type === "prop") {
          this.game.damageProp(target.prop, bullet.damage, _hit, { explosive: false });
          this.game.effects.bulletImpact(_hit, _dir, 0xffc57a, 0.8);
        } else {
          const result = target.boss.takeHit(bullet.damage, _hit, target.box, _dir);
          if (result?.hit) {
            this.game.effects.enemyHit(_hit, _dir, true);
          }
        }
        if (bullet.pierce > 0) {
          bullet.pierce--;
        } else {
          bullet.dead = true;
        }
      }
      if (bullet.dead) continue;
      bullet.x = nx;
      bullet.y = ny;
      bullet.life -= dt;
      bullet.trailTimer -= dt;
      if (bullet.trailTimer <= 0) {
        bullet.trailTimer = bullet.weapon === "flame" ? 0.018 : bullet.weapon === "laser" ? 0.02 : 0.045;
        this.spawnTrail(bullet.x - Math.cos(Math.atan2(bullet.vy, bullet.vx)) * 0.3, bullet.y - Math.sin(Math.atan2(bullet.vy, bullet.vx)) * 0.3, bullet.color, bullet.weapon, bullet.size);
      }
      if (bullet.life <= 0 || bullet.x < -10 || bullet.x > 215 || bullet.y < -1 || bullet.y > 24) {
        bullet.dead = true;
      }
      bullet.group.position.set(bullet.x, bullet.y, 0.08);
      if (bullet.weapon === "flame") {
        bullet.group.scale.setScalar(0.85 + Math.sin(this.game.time * 60 + bullet.x) * 0.08 + (bullet.life / bullet.maxLife) * 0.35);
      }
    }
    this.playerBullets = this.cleanup(this.playerBullets);
  }

  spawnTrail(x, y, color, weapon, size = 1) {
    const fx = this.game.effects;
    if (weapon === "flame") {
      fx.smoke.spawn({
        x, y, z: rand(-0.1, 0.15),
        vx: rand(-0.4, 0.4), vy: rand(0.2, 1.2), vz: 0,
        life: rand(0.25, 0.5), size: rand(0.1, 0.22) * size, growth: 0.7,
        color: 0x4b3a2d, alpha: 0.12, drag: 2.5,
      });
      fx.sparks.spawn({
        x: x + rand(-0.1, 0.1), y: y + rand(-0.1, 0.1), z: 0,
        vx: rand(-0.8, 0.8), vy: rand(-0.2, 1.2),
        life: rand(0.1, 0.22), size: rand(0.025, 0.06), color: Math.random() < 0.4 ? 0xffe3a0 : 0xff6a2e,
        gravity: -0.4, drag: 2,
      });
      return;
    }
    fx.sparks.spawn({
      x: x + rand(-0.05, 0.05), y: y + rand(-0.05, 0.05), z: rand(-0.05, 0.1),
      vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3),
      life: rand(0.06, 0.16), size: rand(0.018, 0.04) * size,
      color, drag: 4,
    });
  }

  updateEnemyBullets(dt) {
    const player = this.game.player;
    for (const bullet of this.enemyBullets) {
      if (bullet.dead) continue;
      if (bullet.homing > 0) {
        const target = player.getHitCenter();
        const desired = Math.atan2(target.y - bullet.y, target.x - bullet.x);
        const current = Math.atan2(bullet.vy, bullet.vx);
        let delta = ((desired - current + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        delta = clamp(delta, -bullet.homing * dt, bullet.homing * dt);
        const angle = current + delta;
        bullet.vx = Math.cos(angle) * bullet.speed;
        bullet.vy = Math.sin(angle) * bullet.speed;
      }
      const ox = bullet.x;
      const oy = bullet.y;
      const nx = ox + bullet.vx * dt;
      const ny = oy + bullet.vy * dt;
      const hb = player.getHurtBox();
      const t = segmentAABB(ox, oy, nx, ny, hb.x, hb.y, hb.x + hb.w, hb.y + hb.h);
      let hitPlayer = false;
      if (t !== null && t >= 0 && t <= 1) {
        const hx = ox + (nx - ox) * t;
        const hy = oy + (ny - oy) * t;
        _hit.set(hx, hy, 0.1);
        _dir.set(bullet.vx, bullet.vy).normalize();
        hitPlayer = player.takeDamage(bullet.damage, bullet.x, bullet.y);
        this.game.effects.bulletImpact(_hit, _dir, bullet.color, 0.9);
      }
      bullet.x = nx;
      bullet.y = ny;
      bullet.life -= dt;
      bullet.trailTimer -= dt;
      if (bullet.trailTimer <= 0) {
        bullet.trailTimer = bullet.kind === "rocket" ? 0.035 : 0.05;
        this.spawnTrail(bullet.x, bullet.y, bullet.color, bullet.kind === "rocket" ? "flame" : "laser", 0.7);
        if (bullet.kind === "rocket") {
          this.game.effects.smoke.spawn({
            x: bullet.x + rand(-0.1, 0.1), y: bullet.y + rand(-0.1, 0.1), z: rand(-0.1, 0.1),
            vx: rand(-0.6, 0.6), vy: rand(0.2, 1), life: rand(0.35, 0.8),
            size: rand(0.12, 0.26), growth: 0.8, color: 0x38332c, alpha: 0.18, drag: 1.8,
          });
        }
      }
      bullet.group.position.set(bullet.x, bullet.y, 0.1);
      bullet.group.rotation.z = Math.atan2(bullet.vy, bullet.vx);
      if (bullet.group.userData.flame) {
        bullet.group.userData.flame.scale.setScalar(0.5 + Math.sin(this.game.time * 55 + bullet.x) * 0.12);
      }
      const floor = this.game.world.floorAt(bullet.x);
      const floorHit = floor !== null && bullet.y <= 0.08;
      if (hitPlayer || floorHit) {
        if (bullet.kind === "rocket" || bullet.explodeRadius) {
          this.explodeVisual(bullet.x, Math.max(0.1, bullet.y), bullet.color, 0.9);
          const dx = player.x - bullet.x;
          const dy = player.getHitCenter().y - bullet.y;
          if (Math.hypot(dx, dy) < bullet.explodeRadius + 0.4) {
            player.takeDamage(14, bullet.x, bullet.y);
          }
        }
        bullet.dead = true;
      }
      if (bullet.life <= 0 || bullet.x < -15 || bullet.x > 220 || bullet.y < -2 || bullet.y > 28) {
        if (bullet.kind === "rocket") this.explodeVisual(bullet.x, Math.max(0.1, bullet.y), bullet.color, 0.8);
        bullet.dead = true;
      }
    }
    this.enemyBullets = this.cleanup(this.enemyBullets);
  }

  updateGrenades(dt) {
    const player = this.game.player;
    for (const g of this.grenades) {
      if (g.dead) continue;
      g.fuse -= dt;
      g.vel.y -= 25 * dt;
      g.pos.x += g.vel.x * dt;
      g.pos.y += g.vel.y * dt;
      const floor = this.game.world.floorAt(g.pos.x);
      if (floor !== null && g.pos.y < 0.12) {
        g.pos.y = 0.12;
        if (Math.abs(g.vel.y) > 1) {
          g.vel.y = Math.abs(g.vel.y) * 0.38;
          g.vel.x *= 0.7;
          this.game.audio?.impact();
        } else {
          g.vel.y = 0;
          g.vel.x *= 0.82;
        }
      }
      g.group.position.copy(g.pos);
      g.group.rotation.z += g.spin * dt;
      g.group.rotation.x += g.spin * 0.6 * dt;
      g.trailTimer -= dt;
      if (g.trailTimer <= 0) {
        g.trailTimer = 0.04;
        this.game.effects.smoke.spawn({
          x: g.pos.x + rand(-0.05, 0.05), y: g.pos.y, z: rand(-0.05, 0.05),
          vx: rand(-0.2, 0.2), vy: rand(0.1, 0.4), life: rand(0.25, 0.6),
          size: rand(0.07, 0.15), growth: 0.5, color: 0x4c463a, alpha: 0.16, drag: 2,
        });
      }
      if (g.fuse <= 0 || g.pos.y < -4) {
        g.dead = true;
        this.explodeAt(g.pos, 3.2, 82, { player: true, props: true });
      }
    }
    this.grenades = this.cleanup(this.grenades, true);
    if (this.grenades.length > 0) {
      const any = this.grenades.some((g) => g.fuse < 0.55);
      if (any) this.game.ui?.setThreat(0.55);
    }
    // Danger arcs for incoming rockets are visual only; kept cheap.
    for (const b of this.enemyBullets) {
      if (b.kind === "rocket" && b.life < 1.8) {
        this.game.ui?.setThreat(0.35);
      }
    }
    void player;
  }

  explodeAt(pos, radius, damage, opts = {}) {
    const fx = this.game.effects;
    fx.explosion(new THREE.Vector3(pos.x, pos.y, 0.2), radius * 0.46, 0xff7a30, 0.5);
    fx.spawnDecal?.(pos.x, 0, radius * 0.38);
    this.game.audio?.explosion(1.1);
    this.game.shake.add(0.55);
    const enemies = this.game.enemies?.enemies ?? [];
    for (const enemy of enemies) {
      if (enemy.dead) continue;
      const ex = enemy.x;
      const ey = enemy.y + enemy.hitH * 0.5;
      const dist = Math.hypot(ex - pos.x, ey - pos.y);
      if (dist > radius) continue;
      const falloff = clamp(1 - dist / radius, 0.25, 1);
      _hit.set(ex, Math.max(0.2, ey), 0.1);
      _dir.set(ex - pos.x, ey - pos.y).normalize();
      enemy.takeHit(damage * falloff, _hit, { direction: _dir, explosive: true });
    }
    const boss = this.game.boss;
    if (boss && boss.active && boss.hittable) {
      boss.takeExplosion(damage * 0.8, new THREE.Vector3(pos.x, pos.y, 0.2), radius);
    }
    if (opts.props !== false) {
      for (const prop of this.game.world.props ?? []) {
        if (!prop.alive) continue;
        const dist = Math.hypot(prop.x - pos.x, prop.y - pos.y);
        if (dist > radius * 1.1) continue;
        const falloff = clamp(1 - dist / radius, 0.3, 1);
        this.game.damageProp(prop, damage * falloff, new THREE.Vector3(prop.x, prop.y, 0), {
          explosive: true,
          chain: (opts.chain ?? 0) + 1,
        });
      }
    }
    if (opts.player !== false) {
      const player = this.game.player;
      if (player && !player.dead) {
        const dx = player.x - pos.x;
        const dy = player.getHitCenter().y - pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist < radius * 0.72) {
          player.takeDamage(14 * clamp(1 - dist / radius, 0.2, 1), pos.x, pos.y);
        }
      }
    }
  }

  explodeVisual(x, y, color, scale = 1) {
    this.game.effects.explosion(new THREE.Vector3(x, y, 0.2), scale, color, 0.22 * scale);
    this.game.audio?.explosion(0.5);
  }

  cleanup(list, isGrenade = false) {
    const kept = [];
    for (const item of list) {
      if (!item.dead) {
        kept.push(item);
        continue;
      }
      if (item.group) {
        this.scene.remove(item.group);
        item.group.traverse((child) => {
          if (child.isSprite) {
            child.material?.dispose?.();
          }
        });
      }
    }
    return kept;
  }

  clear() {
    for (const b of this.playerBullets) if (b.group) this.scene.remove(b.group);
    for (const b of this.enemyBullets) if (b.group) this.scene.remove(b.group);
    for (const g of this.grenades) if (g.group) this.scene.remove(g.group);
    this.playerBullets = [];
    this.enemyBullets = [];
    this.grenades = [];
  }

  clearEnemyBullets() {
    for (const b of this.enemyBullets) if (b.group) this.scene.remove(b.group);
    this.enemyBullets = [];
  }

  update(dt) {
    this.updatePlayerBullets(dt);
    this.updateEnemyBullets(dt);
    this.updateGrenades(dt);
  }
}

export { pointSegmentDistance };
