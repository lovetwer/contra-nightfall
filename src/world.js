import * as THREE from "three";
import { createMaterials } from "./env/materials.js";
import { SceneBuilder, FLOOR_SEGMENTS, ARENA, canvasTexture, makeSoftTexture, makeSmokeTexture, makeFlameTexture, makeHazardTexture } from "./env/common.js";
import { createSky, createBackdrop } from "./env/sky.js";
import { buildTerrain } from "./env/terrain.js";
import { buildVegetation } from "./env/vegetation.js";
import { buildStructures } from "./env/structures.js";
import { buildProps, createPickup } from "./env/props.js";
import { damp, rand, smoothstep, zoneForX } from "./utils.js";

const PALETTES = [
  {
    fog: 0x142e28, fogDensity: 0.0105,
    hemiSky: 0x7aa99d, hemiGround: 0x302516, hemiIntensity: 0.72,
    sun: 0xffd39d, sunIntensity: 3.4,
    fill: 0x4e9d9d, fillIntensity: 0.65,
    skyTop: 0x06141c, skyHorizon: 0xc38150, skyHaze: 0x586554,
    clouds: 0x593b34, cloudBright: 0xd5915f,
  },
  {
    fog: 0x172c22, fogDensity: 0.012,
    hemiSky: 0x759c88, hemiGround: 0x2a2317, hemiIntensity: 0.62,
    sun: 0xffc887, sunIntensity: 3.1,
    fill: 0x4b8e8c, fillIntensity: 0.5,
    skyTop: 0x061315, skyHorizon: 0xb66b41, skyHaze: 0x4f5a4b,
    clouds: 0x4d312c, cloudBright: 0xc88350,
  },
  {
    fog: 0x221515, fogDensity: 0.0135,
    hemiSky: 0x80605a, hemiGround: 0x211710, hemiIntensity: 0.55,
    sun: 0xffb078, sunIntensity: 2.7,
    fill: 0x8c4942, fillIntensity: 0.58,
    skyTop: 0x080a10, skyHorizon: 0xa64b35, skyHaze: 0x4e403d,
    clouds: 0x3f292b, cloudBright: 0xc35f3f,
  },
];

const BOSS_PALETTE = {
  fog: 0x200b0c, fogDensity: 0.016,
  hemiSky: 0x8a3c3c, hemiGround: 0x1b0f0c, hemiIntensity: 0.38,
  sun: 0xff8258, sunIntensity: 2.0,
  fill: 0xb5363f, fillIntensity: 0.65,
  skyTop: 0x08060b, skyHorizon: 0x8e2e25, skyHaze: 0x3b2827,
  clouds: 0x2f1c1e, cloudBright: 0xb5422c,
};

export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.group = new THREE.Group();
    this.group.name = "world";
    scene.add(this.group);
    this.rng = Math.random;
    this.time = 0;
    this.zone = -1;
    this.bossActive = false;
    this.waterMats = [];
    this.glints = [];
    this.floorSegments = FLOOR_SEGMENTS;
    this.arena = ARENA;

    this.textures = {
      soft: makeSoftTexture(128),
      smoke: makeSmokeTexture(128),
      flame: makeFlameTexture(),
      hazard: canvasTexture(makeHazardTexture(), { aniso: 8, srgb: true }),
    };

    const materialSet = createMaterials(renderer);
    this.materials = materialSet.materials;
    this.windUniforms = materialSet.windUniforms;
    this.windUniformsStrong = materialSet.windUniformsStrong;
    this.materials.waterFactory = materialSet.waterMaterialFactory;
    this.materials.waterfallFactory = materialSet.waterfallMaterialFactory;

    this.materials.hazardStripe = new THREE.MeshStandardMaterial({
      map: this.textures.hazard,
      color: 0xc4b184,
      roughness: 0.6,
      metalness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.materials.black = new THREE.MeshBasicMaterial({ color: 0x030707 });
    this.materials.glowWhite = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeafffb).multiplyScalar(2.2) });

    this.scene.fog = new THREE.FogExp2(0x142e28, 0.011);
    this.builder = new SceneBuilder(this.group);
    this.defineBatches();
    this.setupLights();
    createSky(this);
    createBackdrop(this);
    buildTerrain(this);
    buildStructures(this);
    buildVegetation(this);
    buildProps(this);
    this.builder.finalize();

    this.pickupTarget = new THREE.Color();
    this.targetPalette = { ...PALETTES[0] };
    this.currentColors = {
      fog: new THREE.Color(PALETTES[0].fog),
      hemiSky: new THREE.Color(PALETTES[0].hemiSky),
      hemiGround: new THREE.Color(PALETTES[0].hemiGround),
      sun: new THREE.Color(PALETTES[0].sun),
      fill: new THREE.Color(PALETTES[0].fill),
      skyTop: new THREE.Color(PALETTES[0].skyTop),
      skyHorizon: new THREE.Color(PALETTES[0].skyHorizon),
      skyHaze: new THREE.Color(PALETTES[0].skyHaze),
      clouds: new THREE.Color(PALETTES[0].clouds),
      cloudBright: new THREE.Color(PALETTES[0].cloudBright),
    };
    this.setZone(0, true);
    this._focusX = 0;
    this._tmpColor = new THREE.Color();
    this._v = new THREE.Vector3();
  }

  defineBatches() {
    const { builder, materials } = this;
    const defs = [
      ["trunk", materials.bark, true, true],
      ["leafDeep", materials.leafDeep, true, true],
      ["leafMid", materials.leafMid, true, true],
      ["leafWarm", materials.leafWarm, true, true],
      ["leafDark", materials.leafDark, false, false],
      ["grass", materials.grass, false, false],
      ["rock", materials.rock, true, true],
      ["stone", materials.stone, true, true],
      ["stoneDark", materials.stoneDark, true, true],
      ["metal", materials.metal, true, true],
      ["metalDark", materials.metalDark, true, true],
      ["metalRust", materials.rust, true, true],
      ["rust", materials.rust, true, true],
      ["wood", materials.wood, true, true],
      ["sandbag", materials.sandbag, true, true],
      ["rope", materials.rope, false, false],
      ["glowCyan", materials.cyanGlow, false, false],
      ["glowWarm", materials.amberGlow, false, false],
      ["redGlow", materials.redGlow, false, false],
      ["glowWhite", materials.glowWhite, false, false],
      ["hazard", materials.hazardStripe, false, true],
      ["black", materials.black, false, false],
    ];
    for (const [name, material, cast, receive] of defs) {
      builder.define(name, material, { cast, receive });
    }
  }

  setupLights() {
    this.hemi = new THREE.HemisphereLight(0x7aa99d, 0x302516, 0.72);
    this.group.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffd39d, 3.4);
    this.sun.position.set(-14, 26, 16);
    this.sun.castShadow = true;
    const size = this.renderer?.capabilities ? 2048 : 1024;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.camera.near = 0.5;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.camera.left = -30;
    this.sun.shadow.camera.right = 30;
    this.sun.shadow.camera.top = 25;
    this.sun.shadow.camera.bottom = -12;
    this.sun.shadow.bias = -0.00045;
    this.sun.shadow.normalBias = 0.025;
    this.sun.target.position.set(2, 0, -1);
    this.group.add(this.sun);
    this.group.add(this.sun.target);

    this.fill = new THREE.DirectionalLight(0x4e9d9d, 0.65);
    this.fill.position.set(18, 8, -22);
    this.fill.target.position.set(0, 1, 0);
    this.group.add(this.fill);
    this.group.add(this.fill.target);

    // A very faint cool bounce so gunmetal and faces retain silhouette detail.
    this.bounce = new THREE.DirectionalLight(0x27505a, 0.3);
    this.bounce.position.set(12, 2, 15);
    this.bounce.target.position.set(-2, 1, 0);
    this.group.add(this.bounce);
    this.group.add(this.bounce.target);
  }

  setZone(zone, instant = false) {
    if (zone === this.zone) return;
    this.zone = zone;
    this.applyPalette(instant);
  }

  setBossActive(active) {
    if (this.bossActive === active) return;
    this.bossActive = active;
    this.applyPalette(false);
  }

  applyPalette(instant = false) {
    const base = this.bossActive ? BOSS_PALETTE : PALETTES[Math.max(0, this.zone)] ?? PALETTES[0];
    this.targetPalette = { ...base };
    if (instant) {
      this.currentColors.fog.set(base.fog);
      this.currentColors.hemiSky.set(base.hemiSky);
      this.currentColors.hemiGround.set(base.hemiGround);
      this.currentColors.sun.set(base.sun);
      this.currentColors.fill.set(base.fill);
      this.currentColors.skyTop.set(base.skyTop);
      this.currentColors.skyHorizon.set(base.skyHorizon);
      this.currentColors.skyHaze.set(base.skyHaze);
      this.currentColors.clouds.set(base.clouds);
      this.currentColors.cloudBright.set(base.cloudBright);
      this.applyColors();
      this.scene.fog.density = base.fogDensity;
      this.hemi.intensity = base.hemiIntensity;
      this.sun.intensity = base.sunIntensity;
      this.fill.intensity = base.fillIntensity;
    }
  }

  applyColors() {
    this.scene.fog.color.copy(this.currentColors.fog);
    this.hemi.color.copy(this.currentColors.hemiSky);
    this.hemi.groundColor.copy(this.currentColors.hemiGround);
    this.sun.color.copy(this.currentColors.sun);
    this.fill.color.copy(this.currentColors.fill);
    this.skyUniforms.uTopColor.value.copy(this.currentColors.skyTop);
    this.skyUniforms.uHorizonColor.value.copy(this.currentColors.skyHorizon);
    this.skyUniforms.uHazeColor.value.copy(this.currentColors.skyHaze);
    this.skyUniforms.uCloudColor.value.copy(this.currentColors.clouds);
    this.skyUniforms.uSunColor.value.copy(this.currentColors.cloudBright);
  }

  floorAt(x) {
    for (const seg of this.floorSegments) {
      if (x >= seg.x0 && x <= seg.x1) return 0;
    }
    return null;
  }

  activateCheckpoint(cp) {
    if (!cp || cp.active) return;
    cp.active = true;
    cp.collarMat.emissive.setHex(0x2bffb5);
    cp.collarMat.emissiveIntensity = 2.4;
    cp.ringMat.color.setHex(0x74ffd1).multiplyScalar(2.2);
    cp.beamMat.color.setHex(0x74ffd1);
    cp.beamMat.opacity = 0.13;
    cp.glow.material.color.setHex(0x74ffd1);
    cp.glow.material.opacity = 0.55;
    this._tmpColor.setHex(0x74ffd1);
  }

  collectPickup(pickup) {
    if (!pickup || pickup.taken) return;
    pickup.taken = true;
    pickup.group.visible = false;
  }

  spawnPickup(kind, x, y = 1.25, z = -1.1, options = {}) {
    return createPickup(this, kind, x, y, z, options);
  }

  resize(height, fov) {
    const scale = height / (2 * Math.tan((fov * Math.PI) / 360));
    for (const mote of this.motes ?? []) mote.mat.uniforms.uScale.value = scale;
  }

  update(dt, time, camera, focusX = 0, mode = "playing") {
    this.time = time;
    this._focusX = focusX;

    if (this.sky) {
      this.sky.position.copy(camera.position);
      this.skyUniforms.uTime.value = time;
    }
    this.windUniforms.time.value = time;
    this.windUniformsStrong.time.value = time;
    this.waterMats.forEach((mat, i) => {
      mat.uniforms.uTime.value = time * (1 + i * 0.07);
    });
    if (this.waterfallMats) {
      this.waterfallMats[0].uniforms.uTime.value = time;
      this.waterfallMats[1].uniforms.uTime.value = time * 1.35;
    }
    if (this.rayMaterial) this.rayMaterial.uniforms.uTime.value = time;
    if (this.backdropMist) this.backdropMist.material.uniforms.uTime.value = time;

    if (mode !== "paused") {
      if (!this.bossActive) {
        const z = zoneForX(focusX);
        if (z !== this.zone) this.setZone(z);
      }
    }

    const blend = 1 - Math.exp(-1.15 * dt);
    this.currentColors.fog.lerp(this._tmpColor.setHex(this.targetPalette.fog), blend);
    this.currentColors.hemiSky.lerp(this._tmpColor.setHex(this.targetPalette.hemiSky), blend);
    this.currentColors.hemiGround.lerp(this._tmpColor.setHex(this.targetPalette.hemiGround), blend);
    this.currentColors.sun.lerp(this._tmpColor.setHex(this.targetPalette.sun), blend);
    this.currentColors.fill.lerp(this._tmpColor.setHex(this.targetPalette.fill), blend);
    this.currentColors.skyTop.lerp(this._tmpColor.setHex(this.targetPalette.skyTop), blend);
    this.currentColors.skyHorizon.lerp(this._tmpColor.setHex(this.targetPalette.skyHorizon), blend);
    this.currentColors.skyHaze.lerp(this._tmpColor.setHex(this.targetPalette.skyHaze), blend);
    this.currentColors.clouds.lerp(this._tmpColor.setHex(this.targetPalette.clouds), blend);
    this.currentColors.cloudBright.lerp(this._tmpColor.setHex(this.targetPalette.cloudBright), blend);
    this.applyColors();
    this.scene.fog.density = damp(this.scene.fog.density, this.targetPalette.fogDensity, 1.2, dt);
    this.hemi.intensity = damp(this.hemi.intensity, this.targetPalette.hemiIntensity, 1.2, dt);
    this.sun.intensity = damp(this.sun.intensity, this.targetPalette.sunIntensity, 1.2, dt);
    this.fill.intensity = damp(this.fill.intensity, this.targetPalette.fillIntensity, 1.2, dt);

    // Key light follows the action, keeping the shadow frustum tight.
    const follow = focusX;
    this.sun.position.x = follow - 16;
    this.sun.position.z = 17;
    this.sun.target.position.x = follow + 2;
    this.sun.target.updateMatrixWorld();
    this.fill.position.x = follow + 20;
    this.fill.target.position.x = follow;
    this.fill.target.updateMatrixWorld();
    this.bounce.position.x = follow + 12;
    this.bounce.target.position.x = follow - 2;
    this.bounce.target.updateMatrixWorld();

    // Pickups.
    for (const p of this.pickups ?? []) {
      if (p.taken) continue;
      if (p.temporary && p.expireAt && time > p.expireAt) {
        p.taken = true;
        p.group.visible = false;
        continue;
      }
      p.group.position.y = p.baseY + Math.sin(time * 1.6 + p.phase) * 0.13;
      p.group.rotation.y = time * 0.7 + p.phase;
      p.ring.rotation.z = time * 1.4 + p.phase;
      p.innerRing.rotation.z = -time * 1.0;
      if (p.temporary) {
        const remain = p.expireAt - time;
        p.glow.material.opacity = remain < 3 ? 0.2 + Math.abs(Math.sin(time * 8)) * 0.35 : 0.5;
      }
    }

    // Checkpoints.
    for (const cp of this.checkpoints ?? []) {
      const active = cp.active;
      const pulse = 0.65 + Math.sin(time * 2.4 + cp.phase) * 0.35;
      cp.ring.scale.setScalar(1 + Math.sin(time * 1.8 + cp.phase) * 0.08);
      cp.ring.rotation.z = time * (active ? 0.85 : 0.35);
      cp.beamMat.opacity = active ? 0.1 + pulse * 0.05 : 0.045 + pulse * 0.025;
      cp.glow.material.opacity = (active ? 0.55 : 0.3) * (0.7 + pulse * 0.4);
      cp.collarMat.emissiveIntensity = active ? 2.0 + pulse : 0.7 + pulse * 0.4;
    }

    // Torches.
    for (const torch of this.torches ?? []) {
      const flicker = 0.78 + Math.sin(time * 11 + torch.phase) * 0.13 + Math.sin(time * 23.7 + torch.phase * 2) * 0.08;
      torch.light.intensity = 8.5 * flicker;
      for (let i = 0; i < torch.flames.length; i++) {
        const f = torch.flames[i];
        const s = f.scale * (0.86 + flicker * 0.25);
        f.sprite.scale.set((i === 0 ? 0.62 : 0.34) * s, (i === 0 ? 1.3 : 0.82) * s, 1);
        f.sprite.position.y = f.baseY + Math.sin(time * 7 + f.phase) * 0.03;
        f.sprite.material.opacity = 0.55 + flicker * 0.4;
      }
    }

    // Searchlights sweep across the fortress.
    for (const s of this.searchlights ?? []) {
      s.beam.rotation.z = s.rotation + Math.sin(time * s.speed + s.phase) * 0.5;
      s.beam.rotation.x = Math.cos(time * s.speed * 0.7 + s.phase) * 0.22;
      s.source.material.opacity = 0.5 + Math.sin(time * 5 + s.phase) * 0.18;
      s.light.intensity = 6 + Math.sin(time * 2.1 + s.phase) * 2;
    }

    // Emergency lights.
    const bossPulse = this.bossActive ? 1 : 0.12;
    for (const e of this.emergencyLights ?? []) {
      const p = 0.35 + Math.pow(0.5 + 0.5 * Math.sin(time * 3.4 + e.phase), 4);
      e.light.intensity = (2 + p * 8) * bossPulse;
      e.sprite.material.opacity = (0.1 + p * 0.38) * (this.bossActive ? 1.6 : 0.5);
    }
    if (this.fan) this.fan.rotation.z += dt * (this.bossActive ? 3.2 : 0.8);

    // Mist and atmosphere.
    for (const m of this.mistSprites ?? []) {
      m.phase += dt * 0.22;
      m.sprite.position.y = m.baseY + Math.sin(time * 0.4 + m.phase) * 0.55;
      m.sprite.position.x += Math.sin(time * 0.2 + m.phase) * dt * 0.12;
      m.sprite.material.opacity = 0.07 + (Math.sin(time * 0.6 + m.phase) * 0.5 + 0.5) * 0.09;
    }
    for (const h of this.hazeSprites ?? []) {
      h.position.x += dt * 0.08;
    }
    for (const f of this.arenaFog ?? []) {
      f.sprite.position.x += Math.sin(time * 0.12 + f.phase) * dt * 0.18;
      f.sprite.material.opacity = 0.045 + (Math.sin(time * 0.3 + f.phase) * 0.5 + 0.5) * 0.035;
    }
    for (const st of this.steam ?? []) {
      st.sprite.position.y += st.speed * dt;
      st.sprite.position.x = st.baseX + Math.sin(time * 0.6 + st.phase) * 0.5;
      st.sprite.scale.y += dt * 0.35;
      st.sprite.material.opacity -= dt * 0.018;
      if (st.sprite.material.opacity <= 0 || st.sprite.position.y > 6) {
        st.sprite.position.set(st.baseX + rand(-0.3, 0.3), 0.3, st.baseZ + rand(-0.3, 0.3));
        st.sprite.scale.set(rand(1.0, 2.2), rand(1.2, 2.6), 1);
        st.sprite.material.opacity = 0.06;
      }
    }

    // Bioluminescent glints in the chasm.
    for (const g of this.glints ?? []) {
      const s = 0.5 + 0.5 * Math.sin(time * 1.8 + g.phase);
      g.mesh.position.y = g.base.y + Math.sin(time * 0.6 + g.phase) * 0.2;
      g.mesh.scale.setScalar(0.5 + s * 1.3);
    }

    // Fireflies / embers.
    for (const m of this.motes ?? []) m.mat.uniforms.uTime.value = time;
    for (const leaf of this.leaves ?? []) {
      // handled below via fallingLeaves
    }
    if (this.fallingLeaves) {
      const { mesh, data, dummy } = this.fallingLeaves;
      for (let i = 0; i < data.length; i++) {
        const l = data[i];
        l.y -= l.speed * dt;
        l.x += Math.sin(time * 1.25 + l.phase) * l.sway * dt;
        l.rotX += l.rotSpeed * dt;
        l.rotY += l.rotSpeed * 0.6 * dt;
        if (l.y < 0.1) {
          l.y = rand(7, 14);
          l.x = rand(-5, 155);
          l.z = rand(-9, 4.5);
        }
        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(l.rotX, l.rotY, Math.sin(time + l.phase) * 0.5);
        dummy.scale.setScalar(l.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const b of this.birds ?? []) {
      b.bird.position.x += b.speed * dt;
      b.mesh.rotation.z = Math.sin(time * 5 + b.phase) * 0.16;
      b.mesh.scale.y = 0.7 + Math.abs(Math.sin(time * 5 + b.phase)) * 0.6;
      if (b.bird.position.x > 220) {
        b.bird.position.x = -30;
        b.bird.position.y = rand(9, 16);
      }
    }

    if (this.waterfallLight) {
      this.waterfallLight.intensity = 10 + Math.sin(time * 1.9) * 2.5;
    }
    if (this.waterfallFoam) {
      this.waterfallFoam.material.opacity = 0.22 + Math.sin(time * 2.2) * 0.06;
    }

    // Sky sun direction drifts subtly over the mission.
    const sunDir = this.skyUniforms.uSunDir.value;
    sunDir.set(-0.42 - Math.sin(time * 0.005) * 0.02, 0.14, -0.9).normalize();
  }
}
