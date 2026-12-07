import * as THREE from "three";
import { rand, randInt, clamp } from "./utils.js";

const pointVert = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 0.0, 120.0);
    vColor = aColor;
    vAlpha = aAlpha;
  }
`;

const pointFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float edge = smoothstep(1.0, 0.18, d);
    float core = smoothstep(0.6, 0.0, d);
    gl_FragColor = vec4(vColor * (0.7 + core * 0.9), vAlpha * edge);
  }
`;

class ParticlePool {
  constructor(scene, capacity, additive, renderOrder = 5) {
    this.capacity = capacity;
    this.index = 0;
    this.particles = Array.from({ length: capacity }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      life: 0, maxLife: 1,
      size: 0.1, growth: 0,
      color: new THREE.Color(),
      alpha: 1,
      gravity: 0, drag: 0,
      flicker: 0,
      floor: -100,
      bounce: 0,
    }));
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    this.alphas = new Float32Array(capacity);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aColor", new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aSize", new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 400);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1000 } },
      vertexShader: pointVert,
      fragmentShader: pointFrag,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = renderOrder;
    scene.add(this.points);
  }

  spawn(opts) {
    const p = this.particles[this.index];
    const i = this.index;
    this.index = (this.index + 1) % this.capacity;
    p.active = true;
    p.x = opts.x;
    p.y = opts.y;
    p.z = opts.z ?? 0;
    p.vx = opts.vx ?? 0;
    p.vy = opts.vy ?? 0;
    p.vz = opts.vz ?? 0;
    p.life = p.maxLife = opts.life ?? 0.5;
    p.size = opts.size ?? 0.08;
    p.growth = opts.growth ?? 0;
    p.color.set(opts.color ?? 0xffffff);
    p.alpha = opts.alpha ?? 1;
    p.gravity = opts.gravity ?? 0;
    p.drag = opts.drag ?? 0;
    p.flicker = opts.flicker ?? 0;
    p.floor = opts.floor ?? -100;
    p.bounce = opts.bounce ?? 0;
    this.positions[i * 3] = p.x;
    this.positions[i * 3 + 1] = p.y;
    this.positions[i * 3 + 2] = p.z;
    this.colors[i * 3] = p.color.r;
    this.colors[i * 3 + 1] = p.color.g;
    this.colors[i * 3 + 2] = p.color.b;
    this.sizes[i] = p.size;
    this.alphas[i] = p.alpha;
    return p;
  }

  update(dt) {
    let changed = false;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.particles[i];
      if (!p.active) {
        if (this.alphas[i] !== 0) {
          this.alphas[i] = 0;
          this.sizes[i] = 0;
          changed = true;
        }
        continue;
      }
      changed = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }
      p.vy -= p.gravity * dt;
      if (p.drag) {
        const drag = Math.exp(-p.drag * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.vz *= drag;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < p.floor) {
        p.y = p.floor;
        if (p.bounce > 0) {
          p.vy = Math.abs(p.vy) * p.bounce;
          p.vx *= 0.7;
          p.vz *= 0.7;
        } else {
          p.vy = 0;
          p.vx *= 0.85;
          p.vz *= 0.85;
        }
      }
      const t = 1 - p.life / p.maxLife;
      const alphaCurve = t < 0.08 ? t / 0.08 : Math.pow(1 - t, 1.15);
      let a = p.alpha * alphaCurve;
      if (p.flicker) a *= 0.65 + Math.sin(p.life * 61 + i * 12) * 0.35;
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y;
      this.positions[i * 3 + 2] = p.z;
      this.sizes[i] = Math.max(0, p.size + p.growth * t);
      this.alphas[i] = a;
    }
    if (changed) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.aColor.needsUpdate = true;
      this.points.geometry.attributes.aSize.needsUpdate = true;
      this.points.geometry.attributes.aAlpha.needsUpdate = true;
    }
  }
}

function glowTexture(ring = false) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ring) {
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size * 0.5);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.62, "rgba(255,255,255,0.05)");
    g.addColorStop(0.72, "rgba(255,255,255,0.95)");
    g.addColorStop(0.82, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.12, "rgba(255,255,255,0.95)");
    g.addColorStop(0.35, "rgba(255,255,255,0.35)");
    g.addColorStop(0.7, "rgba(255,255,255,0.06)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function scorchTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, "rgba(8,5,3,0.8)");
  g.addColorStop(0.5, "rgba(10,7,4,0.55)");
  g.addColorStop(1, "rgba(10,7,4,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(4,3,2,${rand(0.08, 0.3)})`;
    ctx.lineWidth = rand(0.5, 2);
    ctx.beginPath();
    ctx.moveTo(size / 2 + rand(-8, 8), size / 2 + rand(-8, 8));
    ctx.lineTo(size / 2 + rand(-50, 50), size / 2 + rand(-50, 50));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new ParticlePool(scene, 1800, true, 7);
    this.smoke = new ParticlePool(scene, 450, false, 6);
    this.debris = new ParticlePool(scene, 400, false, 5);
    this.glowTex = glowTexture(false);
    this.ringTex = glowTexture(true);
    this.scorchTex = scorchTexture();
    this.onShake = null;
    this.time = 0;

    this.sprites = [];
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        color: 0xffffff,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      sprite.renderOrder = 8;
      scene.add(sprite);
      this.sprites.push({ sprite, life: 0, maxLife: 1, grow: 1, alpha: 1, vx: 0, vy: 0, spin: 0, velocity: 0 });
    }
    this.spriteIdx = 0;

    this.lights = [];
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(0xff7a30, 0, 18, 1.8);
      light.castShadow = false;
      scene.add(light);
      this.lights.push({ light, life: 0, maxLife: 0.3, base: 0 });
    }
    this.lightIdx = 0;

    // Brass casings.
    this.casingGeo = new THREE.BoxGeometry(0.022, 0.022, 0.075);
    const casingMat = new THREE.MeshStandardMaterial({
      color: 0xd7a54c,
      roughness: 0.32,
      metalness: 0.9,
      emissive: 0x2a1604,
    });
    this.casings = new THREE.InstancedMesh(this.casingGeo, casingMat, 90);
    this.casings.frustumCulled = false;
    this.casings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.casings);
    this.casingData = Array.from({ length: 90 }, () => ({
      active: false,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, life: 0,
    }));
    this.casingIndex = 0;
    this._dummy = new THREE.Object3D();
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);

    // Scorch decals.
    this.decals = [];
    const decalGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.scorchTex,
        transparent: true,
        depthWrite: false,
        opacity: 0,
        color: 0x0b0806,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const mesh = new THREE.Mesh(decalGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 2;
      scene.add(mesh);
      this.decals.push({ mesh, life: 0, maxLife: 1, baseAlpha: 0.4 });
    }
    this.decalIdx = 0;

    this._color = new THREE.Color();
    this._tmp = new THREE.Vector3();
  }

  setViewport(height, fov) {
    const scale = height / (2 * Math.tan((fov * Math.PI) / 360));
    this.sparks.material.uniforms.uScale.value = scale;
    this.smoke.material.uniforms.uScale.value = scale;
    this.debris.material.uniforms.uScale.value = scale;
  }

  muzzleFlash(pos, dir, color = 0xffc16b, intense = 1) {
    this.spawnSprite({
      pos,
      color,
      scale: 0.75 * intense,
      grow: 3.2,
      life: 0.075,
      alpha: 0.9,
    });
    this.spawnSprite({
      pos: { x: pos.x + dir.x * 0.2, y: pos.y + dir.y * 0.2, z: pos.z },
      color: 0xfff0c0,
      scale: 0.3 * intense,
      grow: 1.3,
      life: 0.055,
      alpha: 1,
      ring: true,
    });
    for (let i = 0; i < 5; i++) {
      const spread = rand(-0.35, 0.35);
      const speed = rand(4, 12) * intense;
      this.sparks.spawn({
        x: pos.x,
        y: pos.y,
        z: pos.z + rand(-0.08, 0.08),
        vx: (dir.x * Math.cos(spread) - dir.y * Math.sin(spread)) * speed,
        vy: (dir.y * Math.cos(spread) + dir.x * Math.sin(spread)) * speed,
        life: rand(0.04, 0.14),
        size: rand(0.03, 0.075),
        growth: 0.02,
        color: i % 3 === 0 ? 0xfff2b0 : color,
        drag: 5,
        gravity: 6,
      });
    }
    const l = this.getLight(color, 0.16);
    if (l) {
      l.position.set(pos.x, pos.y + 0.05, pos.z + 0.5);
      l.intensity = 1.8 * intense;
    }
  }

  bulletImpact(pos, dir, color = 0xffc57a, scale = 1) {
    this.spawnSprite({ pos, color, scale: 0.22 * scale, grow: 1.5, life: 0.09, alpha: 0.8 });
    const count = Math.round(5 * scale);
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(dir.y, dir.x) + Math.PI + rand(-0.9, 0.9);
      const s = rand(2, 9) * scale;
      this.sparks.spawn({
        x: pos.x, y: pos.y, z: pos.z + rand(-0.1, 0.1),
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s + rand(0, 2),
        life: rand(0.12, 0.4),
        size: rand(0.025, 0.06),
        color: Math.random() < 0.3 ? 0xffe4a8 : color,
        gravity: 18,
        drag: 1.5,
        floor: 0.02,
        bounce: 0.25,
      });
    }
    for (let i = 0; i < Math.ceil(scale); i++) {
      this.smoke.spawn({
        x: pos.x, y: pos.y, z: pos.z,
        vx: rand(-0.5, 0.5) - dir.x * 0.5,
        vy: rand(0.1, 0.8),
        vz: rand(-0.1, 0.2),
        life: rand(0.4, 1),
        size: rand(0.12, 0.3),
        growth: rand(0.6, 1.4),
        color: 0x5b5a4d,
        alpha: 0.22,
        drag: 1.8,
      });
    }
  }

  enemyHit(pos, dir, armored = false) {
    this.bulletImpact(pos, dir, armored ? 0x8bdcff : 0xff8a55, armored ? 1.1 : 0.85);
    for (let i = 0; i < (armored ? 8 : 4); i++) {
      this.sparks.spawn({
        x: pos.x, y: pos.y, z: pos.z + rand(-0.12, 0.15),
        vx: rand(-5, 5) - dir.x * 2,
        vy: rand(-1, 7),
        vz: rand(-1.5, 1.5),
        life: rand(0.15, 0.5),
        size: rand(0.035, 0.09),
        color: armored ? 0x7fe7ff : 0xff5a2f,
        gravity: 20,
        drag: 1,
        floor: 0.03,
        bounce: 0.3,
      });
    }
  }

  bloodImpact(pos, dir) {
    this.enemyHit(pos, dir, false);
  }

  explosion(pos, scale = 1, color = 0xff7a2e, shake = 0.45) {
    if (this.onShake) this.onShake(shake);
    const s = scale;
    this.spawnSprite({ pos, color: 0xfff0c0, scale: 1.1 * s, grow: 7 * s, life: 0.16, alpha: 1 });
    this.spawnSprite({
      pos,
      color,
      scale: 0.7 * s,
      grow: 7.5 * s,
      life: 0.42,
      alpha: 0.8,
      ring: true,
    });
    for (let i = 0; i < Math.round(24 * s); i++) {
      const a = rand(0, Math.PI * 2);
      const speed = rand(3, 15) * s;
      this.sparks.spawn({
        x: pos.x + rand(-0.2, 0.2), y: pos.y + rand(-0.2, 0.2), z: pos.z + rand(-0.1, 0.15),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed + rand(0, 5),
        vz: rand(-2, 2),
        life: rand(0.25, 0.95),
        size: rand(0.04, 0.16) * Math.sqrt(s),
        growth: rand(0, 0.15),
        color: Math.random() < 0.35 ? 0xfff2bd : Math.random() < 0.7 ? color : 0xff3a1a,
        gravity: 22,
        drag: 1.8,
        flicker: 0.45,
        floor: 0.03,
        bounce: 0.3,
      });
    }
    for (let i = 0; i < Math.round(12 * s); i++) {
      this.smoke.spawn({
        x: pos.x + rand(-0.5, 0.5) * s,
        y: pos.y + rand(-0.2, 0.6) * s,
        z: pos.z + rand(-0.3, 0.3),
        vx: rand(-2.5, 2.5) * s,
        vy: rand(0.5, 4.5) * s,
        vz: rand(-1, 1),
        life: rand(1.2, 2.8),
        size: rand(0.4, 0.9) * s,
        growth: rand(1.2, 2.6) * s,
        color: Math.random() < 0.4 ? 0x2a231d : 0x4c4336,
        alpha: rand(0.16, 0.32),
        drag: 1.1,
        gravity: -0.25,
      });
    }
    for (let i = 0; i < Math.round(8 * s); i++) {
      const vel = new THREE.Vector3(rand(-9, 9), rand(3, 14), rand(-3, 3)).multiplyScalar(Math.sqrt(s));
      this.debris.spawn({
        x: pos.x, y: pos.y + 0.2, z: pos.z + rand(-0.2, 0.2),
        vx: vel.x, vy: vel.y, vz: vel.z,
        life: rand(0.7, 1.5),
        size: rand(0.06, 0.16),
        color: Math.random() < 0.3 ? 0x60442b : 0x28211b,
        gravity: 25,
        drag: 0.4,
        floor: 0.04,
        bounce: 0.35,
      });
    }
    const light = this.getLight(color, 0.55);
    if (light) {
      light.position.copy(pos);
      light.position.z += 1;
      light.intensity = 14 * s;
    }
  }

  landingDust(pos) {
    for (let i = 0; i < 7; i++) {
      this.smoke.spawn({
        x: pos.x + rand(-0.4, 0.4),
        y: 0.06,
        z: rand(-0.3, 0.3),
        vx: rand(-1.8, 1.8),
        vy: rand(0.2, 1),
        vz: rand(-0.4, 0.4),
        life: rand(0.4, 0.9),
        size: rand(0.15, 0.35),
        growth: rand(0.7, 1.4),
        color: 0x6f6651,
        alpha: 0.18,
        drag: 2.5,
        gravity: -0.1,
      });
    }
  }

  dashTrail(pos, facing) {
    for (let i = 0; i < 5; i++) {
      this.sparks.spawn({
        x: pos.x + rand(-0.5, 0.2),
        y: pos.y + rand(0.1, 1.4),
        z: rand(-0.2, 0.2),
        vx: -facing * rand(3, 9),
        vy: rand(-0.5, 0.8),
        life: rand(0.15, 0.35),
        size: rand(0.025, 0.06),
        color: Math.random() < 0.3 ? 0xffffff : 0x7ae8ff,
        drag: 3,
      });
    }
    for (let i = 0; i < 2; i++) {
      this.smoke.spawn({
        x: pos.x + rand(-0.3, 0.3),
        y: pos.y + rand(0.05, 0.5),
        z: rand(-0.3, 0.3),
        vx: -facing * rand(1, 3), vy: rand(0.1, 0.6), vz: 0,
        life: rand(0.35, 0.7),
        size: rand(0.25, 0.5),
        growth: 1,
        color: 0x837e6d,
        alpha: 0.12,
        drag: 2,
      });
    }
  }

  spawnSprite({ pos, color = 0xffffff, scale = 1, grow = 1, life = 0.2, alpha = 1, ring = false, vx = 0, vy = 0 }) {
    const slot = this.sprites[this.spriteIdx];
    this.spriteIdx = (this.spriteIdx + 1) % this.sprites.length;
    const sp = slot.sprite;
    sp.visible = true;
    sp.position.set(pos.x, pos.y, pos.z ?? 0.5);
    if (ring) {
      sp.material.map = this.ringTex;
      sp.material.blending = THREE.AdditiveBlending;
    } else {
      sp.material.map = this.glowTex;
      sp.material.blending = THREE.AdditiveBlending;
    }
    sp.material.color.set(color);
    sp.material.opacity = alpha;
    sp.material.needsUpdate = true;
    sp.scale.setScalar(scale);
    slot.life = slot.maxLife = life;
    slot.alpha = alpha;
    slot.baseScale = scale;
    slot.grow = grow;
    slot.vx = vx;
    slot.vy = vy;
    slot.ring = ring;
    return slot;
  }

  spawnCasing(pos, dir, floorY = 0) {
    const c = this.casingData[this.casingIndex];
    this.casingIndex = (this.casingIndex + 1) % this.casingData.length;
    c.active = true;
    c.x = pos.x;
    c.y = pos.y;
    c.z = pos.z;
    c.vx = -dir.x * rand(1.5, 3.5) + rand(-0.4, 0.4);
    c.vy = rand(2, 4.5);
    c.vz = rand(-1.2, 1.2);
    c.rx = rand(0, Math.PI);
    c.ry = rand(0, Math.PI);
    c.rz = rand(0, Math.PI);
    c.wx = rand(-18, 18);
    c.wy = rand(-18, 18);
    c.wz = rand(-18, 18);
    c.life = 2.2;
    c.floor = floorY;
  }

  spawnDecal(x, z = 0, scale = 1) {
    const d = this.decals[this.decalIdx];
    this.decalIdx = (this.decalIdx + 1) % this.decals.length;
    d.mesh.visible = true;
    d.mesh.position.set(x, 0.025, z);
    d.mesh.rotation.z = rand(0, Math.PI * 2);
    d.mesh.scale.setScalar(scale);
    d.life = d.maxLife = 22;
    d.baseAlpha = 0.34;
    d.mesh.material.opacity = 0;
  }

  getLight(color, life) {
    const slot = this.lights[this.lightIdx];
    this.lightIdx = (this.lightIdx + 1) % this.lights.length;
    slot.color = color;
    slot.light.color.set(color);
    slot.life = slot.maxLife = life;
    slot.light.intensity = 0;
    return slot.light;
  }

  update(dt) {
    this.time += dt;
    this.sparks.update(dt);
    this.smoke.update(dt);
    this.debris.update(dt);

    for (const s of this.sprites) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const sp = s.sprite;
      if (s.life <= 0) {
        sp.visible = false;
        continue;
      }
      const t = 1 - s.life / s.maxLife;
      sp.position.x += s.vx * dt;
      sp.position.y += s.vy * dt;
      const scale = s.baseScale + s.grow * t;
      sp.scale.setScalar(scale);
      sp.material.opacity = s.alpha * Math.pow(1 - t, 1.4);
    }

    for (const l of this.lights) {
      if (l.life <= 0) {
        l.light.intensity = 0;
        continue;
      }
      l.life -= dt;
      const t = clamp(l.life / l.maxLife, 0, 1);
      l.light.intensity = t * t * (l.maxLife > 0.3 ? 14 : 2.5);
    }

    const dummy = this._dummy;
    let casingsChanged = false;
    for (let i = 0; i < this.casingData.length; i++) {
      const c = this.casingData[i];
      if (!c.active) {
        this.casings.setMatrixAt(i, this._zero);
        continue;
      }
      casingsChanged = true;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        this.casings.setMatrixAt(i, this._zero);
        continue;
      }
      c.vy -= 24 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      if (c.y < c.floor + 0.015) {
        c.y = c.floor + 0.015;
        c.vy = Math.abs(c.vy) * 0.35;
        if (Math.abs(c.vy) < 0.35) c.vy = 0;
        c.vx *= 0.7;
        c.vz *= 0.7;
        c.wx *= 0.7;
        c.wy *= 0.7;
        c.wz *= 0.7;
      }
      c.rx += c.wx * dt;
      c.ry += c.wy * dt;
      c.rz += c.wz * dt;
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(c.rx, c.ry, c.rz);
      dummy.scale.setScalar(clamp(c.life, 0.01, 1));
      dummy.updateMatrix();
      this.casings.setMatrixAt(i, dummy.matrix);
    }
    if (casingsChanged) this.casings.instanceMatrix.needsUpdate = true;

    for (const d of this.decals) {
      if (d.life <= 0) continue;
      d.life -= dt;
      const t = clamp(d.life / d.maxLife, 0, 1);
      d.mesh.material.opacity = d.baseAlpha * Math.min(1, t * 3) * Math.min(1, (1 - t) * 12 + 0.2);
      if (d.life <= 0) d.mesh.visible = false;
    }
  }

  clear() {
    for (const p of this.sparks.particles) p.active = false;
    for (const p of this.smoke.particles) p.active = false;
    for (const p of this.debris.particles) p.active = false;
    for (const s of this.sprites) {
      s.life = 0;
      s.sprite.visible = false;
    }
    for (const l of this.lights) {
      l.life = 0;
      l.light.intensity = 0;
    }
    for (const c of this.casingData) c.active = false;
    for (const d of this.decals) {
      d.life = 0;
      d.mesh.visible = false;
    }
  }
}
