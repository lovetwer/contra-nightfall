import "@fontsource/orbitron/400.css";
import "@fontsource/orbitron/500.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/800.css";
import "@fontsource/orbitron/900.css";
import "@fontsource/rajdhani/400.css";
import "@fontsource/rajdhani/500.css";
import "@fontsource/rajdhani/600.css";
import "@fontsource/rajdhani/700.css";
import "./style.css";

import { Game } from "./game.js";
import { UI } from "./ui.js";

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

async function boot() {
  const ui = new UI();
  ui.setLoading(7, "正在校准光学系统……");
  await nextFrame();
  await wait(80);

  let game;
  try {
    game = new Game(ui);
    await game.init((percent, status) => ui.setLoading(percent, status));
    window.__game = game;
  } catch (error) {
    console.error("[CONTRA] boot failed", error);
    ui.showFatal();
    const detail = document.querySelector("#fatal-error p");
    if (detail) detail.textContent = `启动失败：${error?.message ?? "未知错误"}。请刷新页面后重试。`;
    return;
  }

  ui.setLoading(100, "战术资源已就绪");
  await wait(220);
  game.showTitle();
  game.start();
  await nextFrame();
  ui.hideLoader();
}

boot();
