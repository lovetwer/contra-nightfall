import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { World } from "./world.js";
import { Player, WEAPONS } from "./player.js";
import { EnemyManager } from "./enemies.js";
import { Boss } from "./boss.js";
import { ProjectileSystem } from "./bullets.js";
import { Effects } from "./effects.js";
import { AudioEngine } from "./audio.js";
import { ARENA } from "./env/common.js";
import { Shake, clamp, damp, rand, zoneForX, ZONES } from "./utils.js";

const FOV = 43;
const BEST_KEY = "contra-nightfall-best";
const MUTE_KEY = "contra-nightfall-muted";
const ZONE_MODES = ["jungle", "temple", "fortress"];
const MAX_DPR = 1.5;
const NO_INPUT = Object.freeze({
  left: false,
  right: false,
  up: false,
  down: false,
  fireHeld: false,
  jumpHeld: false,
  jumpPressed: false,
  dashPressed: false,
  grenadePressed: false,
});
const GAME_KEYS = new Set([
  "KeyA", "KeyD", "KeyW", "KeyS", "KeyJ", "KeyK", "KeyE", "KeyL",
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space",
  "ShiftLeft", "ShiftRight",
]);
const DROP_TABLE = ["health", "grenade", "health", "spread", "laser", "flame", "grenade", "health"];

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

function freshStats() {
  return {
    score: 0,
    kills: 0,
    shots: 0,
    hits: 0,
    time: 0,
    distance: 0,
    jumps: 0,
    dashes: 0,
    grenades: 0,
    checkpoints: 0,
  };
}

function readStore(key, fallback) {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage can be unavailable in private mode */
  }
}

export class Game {
  constructor(ui) {
    this.ui = ui;
    this.canvas = document.getElementById("game-canvas");
    this.state = "loading";
    this.time = 0;
    this.realTime = 0;
    this.lastTime = 0;
    this.raf = 0;
    this.slowmo = 0;
    this.hitStop = 0;
    this.stats = freshStats();
    this.combo = { chain: 0, timer: 0, window: 3.1 };
    this.lives = 3;
    this.best = Math.max(0, Number(readStore(BEST_KEY, "0")) || 0);
    this.muted = readStore(MUTE_KEY, "0") === "1";
    this.lastScore = -1;
    this.lastBest = -1;
    this.lastCheckpoint = { x: 3, respawnX: 3, name: "START" };
    this.currentZone = 0;
    this.visitedZones = new Set([0]);
    this.bossEncountered = false;
    this.bossDefeated = false;
    this.bossIntroTimer = 0;
    this.victoryTimer = 0;
    this.deathTimer = 0;
    this.deathCause = "";
    this.tutorialTimer = 0;
    this.pendingDeathCleanup = false;
    this.pendingBossReset = false;
    this.held = new Set();
    this.pressed = new Set();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!this.renderer.capabilities.isWebGL2) throw new Error("WebGL 2 不可用");
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040a09);
    this.camera = new THREE.PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.12, 240);
    this.camera.position.set(7.5, 2.6, 15.2);

    this.shake = new Shake();
    this.audio = new AudioEngine();
    this.audio.setMuted(this.muted);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.56,
      0.62,
      0.72
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    const samples = Math.min(4, this.renderer.capabilities.maxSamples || 0);
    if (samples > 0) {
      this.composer.renderTarget1.samples = samples;
      this.composer.renderTarget2.samples = samples;
    }

    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onWindowBlur = this.onWindowBlur.bind(this);
    this.onResize = this.resize.bind(this);
    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onWindowBlur);
    window.addEventListener("resize", this.onResize);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "playing") this.pauseGame();
    });
    this.canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.contextLost = true;
      if (this.state === "playing") this.pauseGame();
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
    });
  }

  async init(progress = () => {}) {
    progress(12, "正在生成战区地形……");
    await nextFrame();
    this.world = new World(this.scene, this.renderer);

    progress(47, "正在布置遗迹与植被……");
    await nextFrame();
    this.effects = new Effects(this.scene);
    this.effects.onShake = (amount) => this.shake.add(amount);
    this.bullets = new ProjectileSystem(this);
    this.player = new Player(this);

    progress(68, "正在部署敌方单位……");
    await nextFrame();
    this.enemies = new EnemyManager(this);
    this.boss = new Boss(this);

    progress(86, "正在校准战术链路……");
    await nextFrame();
    this.ui.initCheckpointMarks(this.world.checkpoints);
    this.ui.setBest(this.best);
    this.ui.setMuted(this.muted);
    this.ui.updateWeapon(WEAPONS.rifle);
    this.ui.updateHealth(100, 100);
    this.ui.updateLives(3, 3);
    this.ui.updateGrenades(4);
    this.ui.setZone(0);
    this.resize();
    this.bindUI();
    progress(100, "战术资源已就绪");
    await nextFrame();
  }

  start() {
    if (this.raf) return;
    this.lastTime = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      this.tick(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  showTitle() {
    if (!this.world) return;
    this.state = "title";
    this.ui.showTitle(this.best);
    this.ui.setHud(false);
    this.ui.hideEndScreens();
    this.ui.hidePause();
    this.ui.hideZoneCard();
    this.ui.hideTutorial();
    this.ui.hideBoss();
    this.ui.hideBossIntro();
    this.ui.setLetterbox(false);
    this.ui.clearToasts();
    this.ui.setMuted(this.muted);
    this.combo.chain = 0;
    this.ui.hideCombo();
    this.player.root.visible = false;
    this.player.sight.visible = false;
    this.boss.reset();
    this.world.setBossActive(false);
    this.world.setZone(0, true);
    this.audio.setMode("menu");
    this.resetTitleCamera();
  }

  beginRun() {
    if (!this.player || !this.world) return;
    if (this.state === "playing" && this.runActive) return;
    this.runActive = true;
    this.ensureAudio();
    this.audio.ui();
    this.ui.hideTitle();
    this.ui.hideEndScreens();
    this.ui.hidePause();
    this.ui.hideZoneCard();
    this.ui.hideTutorial();
    this.ui.hideBoss();
    this.ui.hideBossIntro();
    this.ui.clearToasts();
    this.ui.setLetterbox(false);
    this.ui.setHud(true);

    this.enemies.reset();
    this.bullets.clear();
    this.effects.clear();
    this.resetPickups();
    this.resetCheckpoints();
    this.resetProps();
    this.boss.reset();
    this.world.setBossActive(false);
    this.world.setZone(0, true);

    this.player.resetAt(3, false);
    this.player.grenades = 4;
    this.player.invuln = 1.8;

    this.stats = freshStats();
    this.combo.chain = 0;
    this.combo.timer = 0;
    this.lives = 3;
    this.lastCheckpoint = { x: 3, respawnX: 3, name: "START" };
    this.currentZone = 0;
    this.visitedZones = new Set([0]);
    this.bossEncountered = false;
    this.bossDefeated = false;
    this.bossIntroTimer = 0;
    this.victoryTimer = 0;
    this.deathTimer = 0;
    this.tutorialTimer = 9.5;
    this.pendingDeathCleanup = false;
    this.pendingBossReset = false;
    this.slowmo = 0;
    this.hitStop = 0;
    this.time = 0;
    this.state = "playing";
    this.lastTime = performance.now();

    this.ui.initCheckpointMarks(this.world.checkpoints);
    this.ui.setZone(0);
    this.ui.setObjective(ZONES[0].objective);
    this.ui.updateHealth(this.player.health, this.player.maxHealth);
    this.ui.updateLives(this.lives, 3);
    this.ui.updateGrenades(this.player.grenades);
    this.ui.updateWeapon(WEAPONS[this.player.weapon]);
    this.ui.updateCombo(0, 0, 1);
    this.ui.setThreat(0);
    this.lastScore = -1;
    this.lastBest = -1;
    this.syncHud(true);
    this.ui.showZoneCard(ZONES[0], 4200);
    this.ui.showTutorial();
    this.audio.setMode("jungle", true);
    this.camera.position.set(7.2, 2.5, 15.0);
    this.camera.lookAt(8.2, 1.7, 0);
  }

  returnToTitle() {
    if (!this.player) return;
    this.state = "title";
    this.runActive = false;
    this.held.clear();
    this.pressed.clear();
    this.bullets.clear();
    this.effects.clear();
    this.boss.reset();
    this.bossEncountered = false;
    this.bossDefeated = false;
    this.victoryTimer = 0;
    this.bossIntroTimer = 0;
    this.pendingDeathCleanup = false;
    this.pendingBossReset = false;
    this.slowmo = 0;
    this.hitStop = 0;
    this.world.setBossActive(false);
    this.world.setZone(0, true);
    this.enemies.reset();
    this.resetPickups();
    this.resetCheckpoints();
    this.resetProps();
    this.player.resetAt(3, false);
    this.player.root.visible = false;
    this.player.sight.visible = false;
    this.combo.chain = 0;
    this.ui.hideCombo();
    this.ui.initCheckpointMarks(this.world.checkpoints);
    this.ui.hideHud();
    this.ui.hideEndScreens();
    this.ui.hidePause();
    this.ui.hideZoneCard();
    this.ui.hideTutorial();
    this.ui.hideBoss();
    this.ui.hideBossIntro();
    this.ui.setLetterbox(false);
    this.ui.clearToasts();
    this.ui.showTitle(this.best);
    this.ui.setMuted(this.muted);
    this.audio.setMode("menu");
    this.resetTitleCamera();
  }

  pauseGame() {
    if (this.state !== "playing" || this.contextLost) return;
    this.state = "paused";
    this.held.clear();
    this.pressed.clear();
    this.ui.showPause();
    this.audio.ui();
  }

  resumeGame() {
    if (this.state !== "paused") return;
    this.state = "playing";
    this.lastTime = performance.now();
    this.ui.hidePause();
    this.audio.ui();
  }

  togglePause() {
    if (this.state === "playing") this.pauseGame();
    else if (this.state === "paused") this.resumeGame();
  }

  onWindowBlur() {
    this.held.clear();
    this.pressed.clear();
    if (this.state === "playing") this.pauseGame();
  }

  bindUI() {
    const bind = (id, handler) => {
      document.getElementById(id)?.addEventListener("click", (event) => {
        event.preventDefault();
        this.ensureAudio();
        this.audio.ui();
        handler();
      });
    };
    bind("start-button", () => this.beginRun());
    bind("resume-button", () => this.resumeGame());
    bind("restart-button", () => this.beginRun());
    bind("quit-button", () => this.returnToTitle());
    bind("retry-button", () => this.beginRun());
    bind("again-button", () => this.beginRun());
    bind("go-title-button", () => this.returnToTitle());
    bind("win-title-button", () => this.returnToTitle());
    bind("mute-button", () => this.toggleMute());
  }

  ensureAudio() {
    this.audio.setMuted(this.muted);
    try {
      const promise = this.audio.init();
      if (promise?.catch) promise.catch(() => {});
    } catch {
      /* audio is optional */
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.ui.setMuted(this.muted);
    writeStore(MUTE_KEY, this.muted ? "1" : "0");
    if (!this.muted) this.ensureAudio();
  }

  onKeyDown(event) {
    const code = event.code;
    if (this.state === "loading") return;

    if (code === "Escape" || code === "KeyP") {
      if (this.state === "playing" || this.state === "paused") {
        event.preventDefault();
        this.togglePause();
        return;
      }
      if (this.state === "gameover" || this.state === "victory") {
        event.preventDefault();
        this.returnToTitle();
        return;
      }
    }

    if (this.state === "title") {
      if (code === "Enter" || code === "Space" || code === "KeyJ") {
        event.preventDefault();
        this.beginRun();
      }
      return;
    }
    if (this.state === "gameover" || this.state === "victory") {
      if (code === "Enter" || code === "Space") {
        event.preventDefault();
        this.beginRun();
      }
      return;
    }
    if (this.state === "paused") {
      if (code === "Enter") {
        event.preventDefault();
        this.resumeGame();
      }
      return;
    }
    if (this.state !== "playing") return;
    if (GAME_KEYS.has(code)) event.preventDefault();
    this.held.add(code);
    if (!event.repeat) this.pressed.add(code);
  }

  onKeyUp(event) {
    this.held.delete(event.code);
  }

  getInput() {
    return {
      left: this.held.has("KeyA") || this.held.has("ArrowLeft"),
      right: this.held.has("KeyD") || this.held.has("ArrowRight"),
      up: this.held.has("KeyW") || this.held.has("ArrowUp"),
      down: this.held.has("KeyS") || this.held.has("ArrowDown"),
      fireHeld: this.held.has("KeyJ"),
      jumpHeld: this.held.has("KeyK") || this.held.has("Space"),
      jumpPressed: this.pressed.has("KeyK") || this.pressed.has("Space"),
      dashPressed:
        this.pressed.has("ShiftLeft") || this.pressed.has("ShiftRight") || this.pressed.has("KeyL"),
      grenadePressed: this.pressed.has("KeyE"),
    };
  }

  resetPickups() {
    if (!this.world) return;
    for (const pickup of [...this.world.pickups]) {
      if (pickup.temporary) {
        pickup.taken = true;
        pickup.group.removeFromParent();
      } else {
        pickup.taken = false;
        pickup.group.visible = true;
        pickup.glow.material.opacity = 0.5;
      }
    }
    this.world.pickups = this.world.pickups.filter((pickup) => !pickup.temporary);
  }

  resetCheckpoints() {
    if (!this.world) return;
    for (const cp of this.world.checkpoints) {
      cp.active = false;
      cp.collarMat.emissive.setHex(0x7a4518);
      cp.collarMat.emissiveIntensity = 1.2;
      cp.ringMat.color.setHex(0xffa342).multiplyScalar(1.8);
      cp.beamMat.color.setHex(0xffa74a);
      cp.beamMat.opacity = 0.07;
      cp.glow.material.color.setHex(0xffa64c);
      cp.glow.material.opacity = 0.45;
    }
  }

  resetProps() {
    if (!this.world) return;
    for (const prop of this.world.props) {
      prop.alive = true;
      prop.hp = prop.maxHp;
      prop.group.visible = true;
      prop.group.scale.set(1, 1, 1);
      prop.group.rotation.set(0, 0, 0);
    }
  }

  resetTitleCamera() {
    this.camera.position.set(7.5, 2.65, 15.2);
    this.camera.lookAt(17, 2.35, 0);
  }

  tick(now) {
    let realDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (!Number.isFinite(realDt) || realDt < 0) realDt = 0;
    realDt = Math.min(realDt, 0.05);
    this.realTime += realDt;
    const shake = this.shake.update(realDt, this.realTime);

    if (this.state !== "paused" && this.state !== "loading" && !this.contextLost) {
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - realDt);
      } else {
        this.slowmo = Math.max(0, this.slowmo - realDt * 0.85);
        const scale = 1 - Math.min(0.72, this.slowmo) * 0.8;
        const gameDt = realDt * scale;
        this.time += gameDt;
        this.update(gameDt);
      }
    }
    this.pressed.clear();
    this.updateCamera(realDt, shake);
    if (!this.contextLost && this.composer) this.composer.render();
  }

  update(dt) {
    if (!this.world) return;
    if (this.state === "title") {
      this.world.update(dt, this.time, this.camera, 14, "title");
      this.effects?.update(dt);
      return;
    }
    if (this.state === "paused" || this.state === "loading") return;

    this.world.update(dt, this.time, this.camera, this.player.x, "playing");
    this.effects.update(dt);

    if (this.state === "playing") {
      this.updatePlaying(dt);
    } else if (this.state === "dying") {
      this.updateDying(dt);
    } else if (this.state === "victoryPending") {
      this.updateVictoryPending(dt);
    } else if (this.state === "victory") {
      this.player.update(dt, NO_INPUT);
    }
  }

  updatePlaying(dt) {
    this.updateIntroTimers(dt);
    const input = this.getInput();
    this.player.update(dt, input);
    if (this.state !== "playing") return;

    this.enemies.update(dt);
    this.boss.update(dt, this.time);
    if (this.state !== "playing") return;

    this.bullets.update(dt);
    if (this.state !== "playing") return;

    this.checkBossTrigger();
    this.updateZones();
    this.updateCheckpoints();
    this.updatePickups();
    this.updateCombo(dt);
    this.stats.time += dt;
    this.syncHud();
  }

  updateIntroTimers(dt) {
    if (this.bossIntroTimer > 0) {
      this.bossIntroTimer -= dt;
      if (this.bossIntroTimer <= 0) this.ui.setLetterbox(false);
    }
    if (this.tutorialTimer > 0) {
      this.tutorialTimer -= dt;
      if (this.tutorialTimer <= 0 || this.player.x > 27) {
        this.tutorialTimer = 0;
        this.ui.hideTutorial();
      }
    }
  }

  checkBossTrigger() {
    if (this.bossEncountered || this.bossDefeated) return;
    if (this.player.x < ARENA.triggerX) return;
    this.bossEncountered = true;
    this.tutorialTimer = 0;
    this.ui.hideTutorial();
    this.ui.hideZoneCard();
    this.ui.clearToasts();
    this.ui.setObjective("摧毁暴君核心");
    this.ui.showBossIntro();
    this.ui.setLetterbox(true);
    this.bossIntroTimer = 3.9;
    this.player.invuln = Math.max(this.player.invuln, 3.4);
    this.enemies.clearArena();
    this.world.setBossActive(true);
    this.audio.setMode("boss");
    this.boss.begin();
    this.shake.add(0.45);
  }

  updateZones() {
    const zone = zoneForX(this.player.x);
    if (zone === this.currentZone) return;
    this.currentZone = zone;
    this.world.setZone(zone);
    this.ui.setZone(zone);
    if (!this.visitedZones.has(zone)) {
      this.visitedZones.add(zone);
      if (!this.bossEncountered || this.bossDefeated) {
        this.ui.showZoneCard(zone, 3700);
      }
    }
    if (!this.bossEncountered && !this.bossDefeated) {
      this.ui.setObjective(ZONES[zone].objective);
      this.audio.setMode(ZONE_MODES[zone]);
    }
  }

  updateCheckpoints() {
    if (!this.world?.checkpoints) return;
    const names = ["ALPHA", "BRAVO", "CHARLIE"];
    for (let i = 0; i < this.world.checkpoints.length; i++) {
      const cp = this.world.checkpoints[i];
      if (cp.active) continue;
      if (this.player.x < cp.x - 0.2 || this.player.x > cp.x + 1.8) continue;
      this.world.activateCheckpoint(cp);
      this.ui.markCheckpoint(i, true);
      this.audio.checkpoint();
      this.stats.score += 250;
      this.stats.checkpoints += 1;
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 25);
      this.ui.updateHealth(this.player.health, this.player.maxHealth);
      this.ui.flashHeal();
      this.lastCheckpoint = { x: cp.x, respawnX: cp.respawnX, name: names[i] ?? "CHECKPOINT" };
      this.effects.spawnSprite({
        pos: new THREE.Vector3(cp.x, 2.35, 0.4),
        color: 0x7dffcf,
        scale: 0.45,
        grow: 2.6,
        life: 0.5,
        alpha: 0.9,
        ring: true,
      });
      this.ui.showToast("检查点已激活", `点位 ${names[i]} · 生命恢复 25`, "success", 3000);
    }
  }

  updatePickups() {
    if (!this.world?.pickups) return;
    for (const pickup of this.world.pickups) {
      if (pickup.taken || !pickup.group.visible) continue;
      if (Math.abs(this.player.x - pickup.x) > 0.95) continue;
      if (pickup.y < this.player.y - 0.5 || pickup.y > this.player.y + 2.15) continue;
      this.collectPickup(pickup);
    }
  }

  collectPickup(pickup) {
    const kind = pickup.kind;
    this.world.collectPickup(pickup);
    this.stats.score += 50;
    this.effects.spawnSprite({
      pos: new THREE.Vector3(pickup.x, pickup.y, 0.35),
      color: kind === "health" ? 0x7dff9d : kind === "grenade" ? 0xffd861 : 0x8ffcff,
      scale: 0.35,
      grow: 2.4,
      life: 0.38,
      alpha: 0.95,
      ring: true,
    });
    if (kind === "health") {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 35);
      this.ui.updateHealth(this.player.health, this.player.maxHealth);
      this.ui.flashHeal();
      this.audio.pickup("health");
      this.ui.showToast("医疗补给", "生命体征恢复 +35", "success", 2600);
    } else if (kind === "grenade") {
      this.player.addGrenades(2);
      this.audio.pickup("grenade");
      this.ui.showToast("手雷补给", "破片手雷 +2", "success", 2400);
    } else if (WEAPONS[kind]) {
      this.player.setWeapon(kind);
      this.ui.updateWeapon(WEAPONS[kind]);
      this.audio.pickup("weapon");
      this.ui.showToast(`获得 ${WEAPONS[kind].name}`, WEAPONS[kind].en, "success", 3000);
    }
    this.syncHud();
  }

  getComboMultiplier() {
    return 1 + Math.min(3, Math.floor(this.combo.chain / 3) * 0.5);
  }

  updateCombo(dt) {
    if (this.combo.chain <= 0) return;
    this.combo.timer = Math.max(0, this.combo.timer - dt);
    if (this.combo.timer <= 0) {
      this.combo.chain = 0;
      this.ui.hideCombo();
      return;
    }
    this.ui.updateCombo(this.combo.chain, this.combo.timer / this.combo.window, this.getComboMultiplier());
  }

  updateDying(dt) {
    if (this.pendingDeathCleanup) {
      this.pendingDeathCleanup = false;
      this.bullets.clear();
      if (this.pendingBossReset) {
        this.pendingBossReset = false;
        this.resetBossEncounter();
      }
    }
    this.deathTimer -= dt;
    this.updateCombo(dt);
    this.syncHud();
    if (this.deathTimer <= 0) this.resolveDeath();
  }

  updateVictoryPending(dt) {
    this.player.update(dt, NO_INPUT);
    this.boss.update(dt, this.time);
    this.updateCombo(dt);
    this.victoryTimer -= dt;
    if (this.victoryTimer <= 0) this.finishVictory();
  }

  onBossDefeated() {
    if (this.bossDefeated) return;
    this.bossDefeated = true;
    this.boss.active = false;
    this.boss.state = "dead";
    this.stats.score += 6000;
    this.stats.kills += 1;
    this.victoryTimer = 2.35;
    this.state = "victoryPending";
    this.slowmo = Math.max(this.slowmo, 0.42);
    this.bullets.clear();
    this.ui.hideBoss();
    this.ui.hideBossIntro();
    this.ui.hideCombo();
    this.ui.setObjective("区域已肃清");
    this.ui.setLetterbox(true);
    this.ui.showToast("暴君已被摧毁", "TYRANT-07 // OFFLINE · 核心熔毁", "success", 5000);
    this.audio.setMode("victory");
    this.audio.victory();
    this.shake.add(1.1);
    this.effects.explosion(
      new THREE.Vector3(ARENA.bossX, 4.2, 0.4),
      2.4,
      0xffcf82,
      0.7
    );
  }

  finishVictory() {
    if (this.state === "victory") return;
    this.state = "victory";
    this.runActive = false;
    this.stats.score += Math.round(this.player.health * 6);
    this.best = Math.max(this.best, this.stats.score);
    writeStore(BEST_KEY, String(this.best));
    this.ui.setBest(this.best);
    this.ui.updateScore(this.stats.score);
    this.ui.hideHud();
    this.ui.hideBoss();
    this.ui.hideBossIntro();
    this.ui.hideCombo();
    this.ui.hideTutorial();
    this.ui.hideZoneCard();
    this.ui.clearToasts();
    this.ui.setLetterbox(false);
    this.ui.showVictory(this.stats);
    this.ui.setObjective("任务完成");
    this.world.setBossActive(false);
    this.world.setZone(2, true);
    this.bullets.clear();
    this.audio.setMode("victory");
  }

  finishGameOver() {
    if (this.state === "gameover") return;
    this.state = "gameover";
    this.runActive = false;
    this.lives = 0;
    this.ui.updateLives(0, 3);
    this.best = Math.max(this.best, this.stats.score);
    writeStore(BEST_KEY, String(this.best));
    this.ui.setBest(this.best);
    this.ui.hideHud();
    this.ui.hideBoss();
    this.ui.hideBossIntro();
    this.ui.hideCombo();
    this.ui.hideTutorial();
    this.ui.hideZoneCard();
    this.ui.setLetterbox(false);
    this.ui.showGameOver(this.stats);
    this.ui.showToast("作战失败", "所有生命体征已消失", "danger", 3600);
    this.bullets.clear();
    this.audio.setMode("menu");
    this.audio.death();
  }

  onEnemyKilled(enemy, pos) {
    if (!enemy || this.state === "title") return;
    this.stats.kills += 1;
    this.combo.chain += 1;
    this.combo.timer = this.combo.window;
    const mult = this.getComboMultiplier();
    const value = Math.round((enemy.score ?? 100) * mult);
    this.stats.score += value;
    this.ui.updateCombo(this.combo.chain, 1, mult);
    this.ui.updateScore(this.stats.score);

    const officer = enemy.def?.variant === "officer";
    const chance =
      enemy.type === "heavy" ? 0.62 : officer ? 0.48 : enemy.type === "drone" ? 0.24 : 0.16;
    if (Math.random() < chance) {
      let kind = DROP_TABLE[Math.floor(Math.random() * DROP_TABLE.length)];
      if (this.player.health < this.player.maxHealth * 0.45 && Math.random() < 0.6) kind = "health";
      this.dropPickup(kind, enemy.x, Math.max(0.75, (pos?.y ?? 1.1) - 0.1));
    }

    if (this.combo.chain > 0 && this.combo.chain % 5 === 0) {
      this.ui.showToast(
        `连续击杀 ×${this.combo.chain}`,
        `伤害倍率 ${mult.toFixed(1)}× · 得分加成`,
        "success",
        2200
      );
      this.audio.checkpoint();
    }
    this.syncHud();
  }

  dropPickup(kind, x, y = 1.15) {
    if (!this.world) return null;
    const pickup = this.world.spawnPickup(kind, x, y, 0.35, { temporary: true });
    if (!pickup) return null;
    pickup.expireAt = this.time + 18;
    pickup.baseY = y;
    this.effects.spawnSprite({
      pos: new THREE.Vector3(x, y, 0.45),
      color: kind === "health" ? 0x7dff9d : kind === "grenade" ? 0xffd861 : 0x8ffcff,
      scale: 0.22,
      grow: 1.8,
      life: 0.3,
      alpha: 0.8,
    });
    return pickup;
  }

  damageProp(prop, damage, hitPos, opts = {}) {
    if (!prop || !prop.alive) return;
    prop.hp -= damage;
    if (prop.hp > 0) return;

    prop.alive = false;
    prop.group.visible = false;
    this.stats.score += prop.kind === "barrel" ? 40 : 20;
    const pos = new THREE.Vector3(prop.x, Math.max(0.35, prop.y ?? 0.5), 0.2);

    if (prop.explode) {
      this.effects.explosion(pos, 1.05, 0xff8a3c, 0.5);
      this.effects.spawnDecal(prop.x, 0, 1.25);
      this.audio.explosion(0.9);
      this.shake.add(0.42);
      if ((opts.chain ?? 0) < 4) {
        this.bullets.explodeAt(pos, 2.7, 52, {
          chain: (opts.chain ?? 0) + 1,
          player: true,
        });
      }
    } else {
      this.effects.explosion(pos, 0.42, 0xc4a06c, 0.16);
      this.effects.spawnDecal(prop.x, 0, 0.9);
      this.audio.impact();
      this.shake.add(0.12);
    }

    if (prop.drop) this.dropPickup(prop.drop, prop.x, 1.05);
    this.ui.updateScore(this.stats.score);
    this.syncHud();
  }

  getPlayerBounds() {
    if (this.bossEncountered && !this.bossDefeated) {
      return { min: ARENA.minX, max: ARENA.maxX };
    }
    return { min: -2.5, max: ARENA.endX - 1.5 };
  }

  spawnGrenade(pos, vel) {
    return this.bullets?.spawnGrenade(pos, vel);
  }

  onPlayerFell() {
    if (this.state !== "playing") return;
    this.player.dead = true;
    this.player.root.visible = false;
    this.player.sight.visible = false;
    this.beginDeath("坠落");
  }

  onPlayerDeath() {
    if (this.state !== "playing") return;
    this.beginDeath("KIA");
  }

  beginDeath(cause) {
    if (this.state !== "playing") return;
    this.state = "dying";
    this.deathCause = cause;
    this.deathTimer = cause === "坠落" ? 1.85 : 2.55;
    this.pendingDeathCleanup = true;
    this.pendingBossReset = this.bossEncountered && !this.bossDefeated;
    this.held.clear();
    this.pressed.clear();
    this.combo.chain = 0;
    this.ui.hideCombo();
    this.ui.hideTutorial();
    this.ui.hideZoneCard();
    this.ui.setLetterbox(false);
    this.slowmo = Math.max(this.slowmo, 0.36);
    this.shake.add(0.9);
    this.audio.death();
    if (cause === "坠落") {
      this.effects.spawnSprite({
        pos: new THREE.Vector3(this.player.x, 0.35, 0.4),
        color: 0xff9a5a,
        scale: 0.7,
        grow: 3,
        life: 0.6,
        alpha: 0.9,
        ring: true,
      });
      this.ui.showToast("坠落深渊", "生命 −1 · 正在重新部署", "danger", 2600);
    } else {
      this.effects.bloodImpact(
        new THREE.Vector3(this.player.x, this.player.y + 1, 0),
        new THREE.Vector3(-this.player.facing, 0.2)
      );
      this.effects.explosion(
        new THREE.Vector3(this.player.x, this.player.y + 0.9, 0.3),
        0.65,
        0xff5a3a,
        0.2
      );
      this.ui.flashDamage(1);
      this.ui.showToast("指挥官阵亡", "生命 −1 · 正在重新部署", "danger", 2600);
    }
  }

  resolveDeath() {
    if (this.state !== "dying") return;
    this.lives = Math.max(0, this.lives - 1);
    this.ui.updateLives(this.lives, 3);
    if (this.lives <= 0) {
      this.finishGameOver();
      return;
    }
    this.respawn();
  }

  respawn() {
    if (!this.player) return;
    this.bullets.clear();
    this.enemies.clearProjectilesAndAttacks();
    const spawnX = this.lastCheckpoint.respawnX ?? this.lastCheckpoint.x ?? 3;
    this.player.resetAt(spawnX, true);
    this.player.grenades = Math.max(2, Math.min(this.player.maxGrenades, this.player.grenades));
    this.player.invuln = 2.2;
    this.player.dead = false;
    this.player.fell = false;
    this.player.root.visible = true;
    this.player.sight.visible = false;

    this.currentZone = zoneForX(spawnX);
    this.world.setZone(this.currentZone, true);
    this.world.setBossActive(false);
    this.ui.setZone(this.currentZone);
    this.ui.setObjective(ZONES[this.currentZone].objective);
    this.ui.updateLives(this.lives, 3);
    this.ui.updateHealth(this.player.health, this.player.maxHealth);
    this.ui.updateGrenades(this.player.grenades);
    this.ui.updateWeapon(WEAPONS[this.player.weapon]);
    this.ui.updateCombo(0, 0, 1);
    this.ui.hideCombo();
    if (this.bossEncountered && !this.bossDefeated) this.resetBossEncounter();
    this.ui.hideBoss();
    this.ui.hideBossIntro();
    this.ui.setLetterbox(false);
    this.ui.setThreat(0);

    this.deathTimer = 0;
    this.deathCause = "";
    this.combo.chain = 0;
    this.combo.timer = 0;
    this.slowmo = 0;
    this.hitStop = 0;
    this.state = "playing";
    this.lastTime = performance.now();
    this.audio.setMode(ZONE_MODES[this.currentZone], true);
    this.shake.add(0.3);
    this.ui.showToast(
      "重新部署",
      `检查点 ${this.lastCheckpoint.name ?? "START"} · 生命 ${this.lives}`,
      "info",
      3000
    );
    this.syncHud(true);
  }

  resetBossEncounter() {
    this.bossEncountered = false;
    this.bossDefeated = false;
    this.bossIntroTimer = 0;
    this.boss.reset();
    this.world.setBossActive(false);
    this.ui.hideBoss();
    this.ui.hideBossIntro();
    this.ui.setLetterbox(false);
    if (this.currentZone === 2) this.ui.setObjective(ZONES[2].objective);
  }

  syncHud(force = false) {
    if (!this.player) return;
    const score = this.stats.score;
    if (force || score !== this.lastScore) {
      this.ui.updateScore(score);
      this.lastScore = score;
    }
    if (score > this.best) {
      this.best = score;
      this.ui.setBest(this.best);
    }
    if (force || this.lives !== this.lastLives) {
      this.ui.updateLives(this.lives, 3);
      this.lastLives = this.lives;
    }
    if (force || this.player.grenades !== this.lastGrenades) {
      this.ui.updateGrenades(this.player.grenades);
      this.lastGrenades = this.player.grenades;
    }
    if (force || this.player.weapon !== this.lastWeapon) {
      this.ui.updateWeapon(WEAPONS[this.player.weapon]);
      this.lastWeapon = this.player.weapon;
    }
    this.ui.updateProgress(this.player.x);
  }

  updateCamera(dt, shake = null) {
    const cam = this.camera;
    if (!this.player) return;
    const player = this.player;
    let focusX = player.x;
    let focusY = player.y;
    let offsetX = 7.1;
    let offsetY = 2.55;
    let camZ = 14.4;
    let lookX = 2.6;
    let lookY = 1.8;
    let lambda = 3.4;

    if (this.state === "title") {
      const t = this.realTime;
      focusX = 13.5 + Math.sin(t * 0.1) * 6.8;
      focusY = 0;
      offsetX = 6.4;
      offsetY = 2.75 + Math.sin(t * 0.16) * 0.38;
      camZ = 15.7 + Math.sin(t * 0.07) * 1.1;
      lookX = 2.3;
      lookY = 2.15;
      lambda = 1.7;
    } else if (this.boss && this.boss.active) {
      const separation = Math.abs(ARENA.bossX - player.x);
      focusX = (player.x + ARENA.bossX) * 0.5;
      focusY = player.y * 0.25;
      offsetX = 3.2 + clamp(separation, 6, 22) * 0.045;
      offsetY = 3.25;
      camZ = clamp(12.4 + separation * 0.6, 19.4, 26.5);
      lookX = 0.4;
      lookY = 2.9;
      lambda = 2.2;
    } else if (this.state === "dying") {
      const falling = this.deathCause === "坠落";
      focusX = player.x;
      focusY = falling ? -1.6 : player.y;
      offsetX = falling ? 7.0 : 6.6;
      offsetY = falling ? 6.2 : 2.35;
      camZ = falling ? 19.5 : 14.5;
      lookX = 1.5;
      lookY = falling ? -1.4 : 1.45;
      lambda = 2.1;
    } else if (this.state === "victoryPending" || this.state === "victory") {
      focusX = player.x + 1.8;
      focusY = player.y * 0.4;
      offsetX = 7.5;
      offsetY = 2.9;
      camZ = 16.1;
      lookX = 1.4;
      lookY = 2.45;
      lambda = 2.2;
    }

    const desiredX = focusX + offsetX;
    const desiredY = offsetY + focusY * 0.16;
    const k = 1 - Math.exp(-lambda * Math.max(0.0001, dt));
    cam.position.x += (desiredX - cam.position.x) * k;
    cam.position.y += (desiredY - cam.position.y) * k;
    cam.position.z += (camZ - cam.position.z) * k;

    if (!this._camLook) this._camLook = new THREE.Vector3();
    this._camLook.set(focusX + lookX, lookY + focusY * 0.55, 0);
    cam.lookAt(this._camLook);

    const targetFov = this.boss?.active ? 56 : cam.aspect < 0.95 ? FOV + 12 : FOV;
    if (Math.abs(cam.fov - targetFov) > 0.02) {
      cam.fov = damp(cam.fov, targetFov, 2.4, dt);
      cam.updateProjectionMatrix();
      this.world?.resize(window.innerHeight, cam.fov);
      this.effects?.setViewport(window.innerHeight, cam.fov);
    }

    if (shake) {
      cam.position.x += shake.x;
      cam.position.y += shake.y;
      cam.rotateZ(shake.roll);
    }
  }

  resize() {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(width, height, false);

    const aspect = width / height;
    const fov = aspect < 0.95 ? FOV + 12 : FOV;
    this.camera.aspect = aspect;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();

    if (this.composer) {
      this.composer.setPixelRatio(this.dpr);
      this.composer.setSize(width, height);
    }
    this.world?.resize(height, fov);
    this.effects?.setViewport(height, fov);
  }
}
