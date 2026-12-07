import { ZONES, fmt, formatTime } from "./utils.js";

const WEAPON_GLYPHS = {
  rifle: `<svg viewBox="0 0 80 32" fill="none" aria-hidden="true"><path d="M5 17h37l5-5h12l3 3h9l2 3-2 3H53l-4 4H36l-4-4H18l-3 7H8l3-7H5v-4Z" fill="currentColor" opacity=".9"/><path d="M31 11V7h14v4M22 13l5-5" stroke="currentColor" stroke-width="2"/></svg>`,
  spread: `<svg viewBox="0 0 80 32" fill="none" aria-hidden="true"><path d="M4 17h28l5-6h10l2-3h8l2 3h14v4h-8l-4 6H48l-3-4H32l-5 5H12l3-5H4v-4Z" fill="currentColor" opacity=".9"/><path d="M18 13h12M52 8V4M58 8V4M64 8V4" stroke="currentColor" stroke-width="2"/></svg>`,
  laser: `<svg viewBox="0 0 80 32" fill="none" aria-hidden="true"><path d="M3 18h27l4-4h9v-4h10l2-2h18l2 3v6l-2 3H53l-3-4H42l-4 5H24l-3-3H3v-3Z" fill="currentColor" opacity=".9"/><path d="M28 10h10M20 22l8 5M34 8V3" stroke="currentColor" stroke-width="2"/></svg>`,
  flame: `<svg viewBox="0 0 80 32" fill="none" aria-hidden="true"><path d="M6 17h22l4-4h8l2-5h7l3 4h8v3h9l4-3h7v5h-8l-5 4h-8l-4-4H36l-4 5H18l-3-4H6v-1Z" fill="currentColor" opacity=".9"/><path d="M27 9h10v4H27zM56 13c3-2 5-5 4-9 4 3 6 8 2 12" stroke="currentColor" stroke-width="2"/></svg>`,
};

export class UI {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $("hud"),
      title: $("title-screen"),
      titleBest: $("title-best"),
      startButton: $("start-button"),
      loader: $("loader"),
      loaderFill: $("loader-fill"),
      loaderStatus: $("loader-status"),
      loaderPercent: $("loader-percent"),
      zoneIndex: $("zone-index"),
      zoneName: $("zone-name"),
      zoneProgress: $("zone-progress-label"),
      progressFill: $("mission-track-fill"),
      checkpointMarks: $("checkpoint-marks"),
      score: $("score-value"),
      best: $("best-value"),
      comboPanel: $("combo-panel"),
      comboValue: $("combo-value"),
      comboTimer: $("combo-timer-fill"),
      objective: $("objective-text"),
      bossHud: $("boss-hud"),
      bossBar: $("boss-bar-fill"),
      bossPhase: $("boss-phase"),
      bossMarks: $("boss-phase-marks"),
      healthFill: $("health-fill"),
      healthGhost: $("health-ghost"),
      healthValue: $("health-value"),
      healthLabel: $("health-label"),
      lives: $("lives-label"),
      weaponIndex: $("weapon-index"),
      weaponEn: $("weapon-en"),
      weaponName: $("weapon-name"),
      weaponStat: $("weapon-stat"),
      weaponGlyph: $("weapon-glyph"),
      grenades: $("grenade-count"),
      hintBar: $("hint-bar"),
      mute: $("mute-button"),
      toastLayer: $("toast-layer"),
      zoneCard: $("zone-card"),
      zoneCardIndex: $("zone-card-index"),
      zoneCardTitle: $("zone-card-title"),
      zoneCardEn: $("zone-card-en"),
      zoneCardDesc: $("zone-card-desc"),
      bossIntro: $("boss-intro"),
      tutorial: $("tutorial"),
      letterbox: $("letterbox"),
      damage: $("damage-flash"),
      heal: $("heal-flash"),
      pause: $("pause-screen"),
      gameover: $("gameover-screen"),
      victory: $("victory-screen"),
      goScore: $("go-score"),
      goKills: $("go-kills"),
      goAccuracy: $("go-accuracy"),
      goTime: $("go-time"),
      winScore: $("win-score"),
      winKills: $("win-kills"),
      winAccuracy: $("win-accuracy"),
      winTime: $("win-time"),
      fatal: $("fatal-error"),
    };
    this.lastProgress = -1;
    this.lastHealth = 100;
    this.ghostTimer = 0;
    this.zoneCardTimer = 0;
    this.toastTimers = [];
    this.damageTimer = 0;
    this.healTimer = 0;
    this.zone = 0;
    this.el.hud.setAttribute("aria-hidden", "true");
  }

  setLoading(percent, status) {
    const p = Math.round(percent);
    this.el.loaderFill.style.width = `${p}%`;
    this.el.loaderPercent.textContent = `${p}%`;
    if (status) this.el.loaderStatus.textContent = status;
  }

  hideLoader() {
    this.el.loader.classList.add("is-hidden");
    window.setTimeout(() => {
      this.el.loader.style.visibility = "hidden";
    }, 700);
  }

  showFatal() {
    this.el.fatal.classList.add("is-visible");
    this.el.loader.classList.add("is-hidden");
  }

  showTitle(best = 0) {
    this.setBest(best);
    this.el.title.classList.add("is-ready");
    this.setHud(false);
  }

  hideTitle() {
    this.el.title.classList.remove("is-ready");
  }

  setHud(visible) {
    this.el.hud.classList.toggle("is-visible", visible);
    this.el.hud.setAttribute("aria-hidden", String(!visible));
  }

  showHud() {
    this.setHud(true);
  }

  hideHud() {
    this.setHud(false);
  }

  setZone(zoneOrIndex) {
    const zone = typeof zoneOrIndex === "number" ? ZONES[zoneOrIndex] : zoneOrIndex;
    this.zone = zone.id;
    this.el.zoneIndex.textContent = zone.index;
    this.el.zoneName.textContent = zone.title;
    this.el.objective.textContent = zone.objective;
    this.el.hud.dataset.zone = String(zone.id);
  }

  setObjective(text) {
    this.el.objective.textContent = text;
  }

  updateProgress(x) {
    const percent = Math.max(0, Math.min(100, (x / 196) * 100));
    const rounded = Math.floor(percent);
    if (rounded === this.lastProgress) return;
    this.lastProgress = rounded;
    this.el.progressFill.style.width = `${percent.toFixed(1)}%`;
    this.el.zoneProgress.textContent = `${rounded}%`;
  }

  updateScore(score) {
    this.el.score.textContent = fmt(score);
  }

  setBest(best) {
    this.el.best.textContent = fmt(best);
    this.el.titleBest.innerHTML = `BEST SCORE <b>${fmt(best)}</b>`;
  }

  updateHealth(value, max) {
    const pct = Math.max(0, Math.min(1, value / max));
    this.el.healthFill.style.width = `${pct * 100}%`;
    this.el.healthValue.textContent = String(Math.max(0, Math.ceil(value)));
    if (pct < this.lastHealth / max) {
      window.clearTimeout(this.ghostTimer);
      this.ghostTimer = window.setTimeout(() => {
        this.el.healthGhost.style.width = `${pct * 100}%`;
      }, 170);
    } else {
      this.el.healthGhost.style.width = `${pct * 100}%`;
    }
    this.lastHealth = value;
    this.el.healthFill.classList.toggle("is-low", pct <= 0.3);
    this.el.healthValue.classList.toggle("is-low", pct <= 0.3);
    this.el.hud.classList.toggle("low-health", pct <= 0.3);
    this.el.healthLabel.textContent = pct <= 0.3 ? "CRITICAL / 生命体征危急" : "VITAL SIGNS / 生命体征";
  }

  updateLives(lives, max = 3) {
    const marks = this.el.lives.querySelectorAll("i");
    marks.forEach((mark, i) => mark.classList.toggle("lost", i >= lives));
    for (let i = marks.length; i < max; i++) {
      const mark = document.createElement("i");
      if (i >= lives) mark.classList.add("lost");
      this.el.lives.appendChild(mark);
    }
  }

  updateGrenades(count) {
    this.el.grenades.textContent = `×${count}`;
  }

  updateWeapon(cfg) {
    if (!cfg) return;
    this.el.weaponIndex.textContent = cfg.index;
    this.el.weaponEn.textContent = cfg.en;
    this.el.weaponName.textContent = cfg.name;
    this.el.weaponStat.textContent = cfg.stat;
    this.el.weaponGlyph.innerHTML = WEAPON_GLYPHS[cfg.glyph] ?? WEAPON_GLYPHS.rifle;
    this.el.weaponGlyph.dataset.weapon = cfg.id;
  }

  showBoss() {
    this.el.bossHud.classList.add("is-visible");
    this.el.hud.classList.add("is-boss");
  }

  hideBoss() {
    this.el.bossHud.classList.remove("is-visible");
    this.el.hud.classList.remove("is-boss");
  }

  updateBoss(health, max, phase = 1) {
    const pct = Math.max(0, Math.min(1, health / max));
    this.el.bossBar.style.width = `${pct * 100}%`;
    this.el.bossHud.classList.toggle("is-phase-two", phase >= 2);
    this.el.bossHud.classList.toggle("is-critical", pct <= 0.2);
  }

  setBossPhase(label) {
    const phase = String(label).includes("II") ? 2 : 1;
    this.el.bossPhase.textContent = label;
    this.el.bossHud.classList.toggle("is-phase-two", phase >= 2);
    this.el.bossMarks.querySelectorAll("i").forEach((mark, i) => {
      mark.classList.toggle("active", i < phase);
    });
  }

  updateCombo(chain, ratio, multiplier = 1) {
    const show = chain > 1;
    this.el.comboPanel.classList.toggle("is-visible", show);
    if (!show) return;
    this.el.comboValue.textContent = String(multiplier);
    this.el.comboTimer.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  }

  hideCombo() {
    this.el.comboPanel.classList.remove("is-visible");
  }

  initCheckpointMarks(checkpoints) {
    this.el.checkpointMarks.innerHTML = "";
    checkpoints.forEach((cp, i) => {
      const mark = document.createElement("span");
      mark.className = "checkpoint-mark";
      mark.dataset.index = String(i);
      mark.style.left = `${Math.max(0, Math.min(100, (cp.x / 196) * 100))}%`;
      this.el.checkpointMarks.appendChild(mark);
    });
  }

  markCheckpoint(index, active = true) {
    const mark = this.el.checkpointMarks.querySelector(`[data-index="${index}"]`);
    mark?.classList.toggle("active", active);
  }

  showZoneCard(zone, duration = 3800) {
    const data = typeof zone === "number" ? ZONES[zone] : zone;
    this.el.zoneCardIndex.textContent = `SECTOR ${data.index}`;
    this.el.zoneCardTitle.textContent = data.title;
    this.el.zoneCardEn.textContent = data.en;
    this.el.zoneCardDesc.textContent = data.desc;
    this.el.zoneCard.classList.remove("is-visible");
    void this.el.zoneCard.offsetWidth;
    this.el.zoneCard.classList.add("is-visible");
    window.clearTimeout(this.zoneCardTimer);
    this.zoneCardTimer = window.setTimeout(() => this.hideZoneCard(), duration);
  }

  hideZoneCard() {
    window.clearTimeout(this.zoneCardTimer);
    this.el.zoneCard.classList.remove("is-visible");
  }

  showBossIntro() {
    this.el.bossIntro.classList.remove("is-visible");
    void this.el.bossIntro.offsetWidth;
    this.el.bossIntro.classList.add("is-visible");
  }

  hideBossIntro() {
    this.el.bossIntro.classList.remove("is-visible");
  }

  showTutorial() {
    this.el.tutorial.classList.add("is-visible");
  }

  hideTutorial() {
    this.el.tutorial.classList.remove("is-visible");
  }

  setLetterbox(active) {
    this.el.letterbox.classList.toggle("is-active", active);
    this.el.hud.classList.toggle("is-cinematic", active);
  }

  showPause() {
    this.el.pause.classList.add("is-visible");
  }

  hidePause() {
    this.el.pause.classList.remove("is-visible");
  }

  hideEndScreens() {
    this.el.gameover.classList.remove("is-visible");
    this.el.victory.classList.remove("is-visible");
    this.el.pause.classList.remove("is-visible");
  }

  computeStats(stats) {
    const accuracy = stats.shots > 0 ? Math.min(100, Math.round((stats.hits / stats.shots) * 100)) : 0;
    return {
      score: fmt(stats.score),
      kills: String(stats.kills).padStart(2, "0"),
      accuracy: `${accuracy}%`,
      time: formatTime(stats.time),
    };
  }

  showGameOver(stats) {
    const data = this.computeStats(stats);
    this.el.goScore.textContent = data.score;
    this.el.goKills.textContent = data.kills;
    this.el.goAccuracy.textContent = data.accuracy;
    this.el.goTime.textContent = data.time;
    this.el.gameover.classList.add("is-visible");
  }

  showVictory(stats) {
    const data = this.computeStats(stats);
    this.el.winScore.textContent = data.score;
    this.el.winKills.textContent = data.kills;
    this.el.winAccuracy.textContent = data.accuracy;
    this.el.winTime.textContent = data.time;
    this.el.victory.classList.add("is-visible");
  }

  flashDamage(intensity = 0.4) {
    this.el.damage.style.setProperty("--intensity", String(Math.min(1, 0.25 + intensity * 2)));
    this.el.damage.classList.remove("is-active");
    void this.el.damage.offsetWidth;
    this.el.damage.classList.add("is-active");
    window.clearTimeout(this.damageTimer);
    this.damageTimer = window.setTimeout(() => this.el.damage.classList.remove("is-active"), 500);
  }

  flashHeal() {
    this.el.heal.classList.remove("is-active");
    void this.el.heal.offsetWidth;
    this.el.heal.classList.add("is-active");
    window.clearTimeout(this.healTimer);
    this.healTimer = window.setTimeout(() => this.el.heal.classList.remove("is-active"), 650);
  }

  showToast(title, sub = "", kind = "info", duration = 3200) {
    const toast = document.createElement("div");
    toast.className = `toast toast-${kind}`;
    const kicker = document.createElement("span");
    kicker.className = "toast-kicker";
    kicker.textContent = kind === "danger" ? "警告 // WARNING" : kind === "success" ? "确认 // CONFIRMED" : "战术更新 // UPDATE";
    const strong = document.createElement("strong");
    strong.textContent = title;
    toast.append(kicker, strong);
    if (sub) {
      const small = document.createElement("span");
      small.className = "toast-sub";
      small.textContent = sub;
      toast.appendChild(small);
    }
    this.el.toastLayer.appendChild(toast);
    while (this.el.toastLayer.children.length > 4) {
      this.el.toastLayer.firstElementChild?.remove();
    }
    const timer = window.setTimeout(() => {
      toast.classList.add("is-out");
      window.setTimeout(() => toast.remove(), 350);
    }, duration);
    this.toastTimers.push(timer);
  }

  clearToasts() {
    this.toastTimers.forEach((t) => window.clearTimeout(t));
    this.toastTimers = [];
    this.el.toastLayer.innerHTML = "";
  }

  setMuted(muted) {
    this.el.mute.classList.toggle("is-muted", muted);
    this.el.mute.setAttribute("aria-pressed", String(muted));
  }

  setThreat(value) {
    document.documentElement.style.setProperty("--threat", String(Math.max(0, Math.min(1, value))));
  }

  pulseLoadHint() {
    this.el.hintBar.classList.add("is-visible");
  }
}
