import { DODGE, FIRE, ROLES, STEP, UPGRADES, WAVES, chooseUpgrade, clamp, createGame, startWave, tick } from "./simulation.mjs";
import { makeScene } from "./scene.mjs";

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  "lobby", "arena", "classes", "start", "world", "role", "health-text", "health", "fire-health", "fire-text",
  "wave", "salvage", "notice", "pause", "attack", "skill", "skill-label", "skill-cd", "dodge", "dodge-cd",
  "controls", "stick", "nub", "camp-ready", "begin-wave", "panel", "panel-tag", "panel-title", "panel-detail", "panel-options",
].map(id => [id, byId(id)]));
const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  KeyJ: "attack", KeyK: "skill", Space: "dodge",
};
const SKILL_LABELS = { taoist: "雷阵", athlete: "冲锋", technician: "哨机" };
const keys = new Set();
const pointers = new Map();
const taps = new Set();
const joystick = { id: null, x: 0, y: 0 };
const scene = makeScene(ui.world);
let selection = "taoist";
let game = null;
let paused = false;
let previousPhase = "";
let lastTime = 0;
let accumulated = 0;
let frame = 0;

function classCards() {
  for (const [id, role] of Object.entries(ROLES)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "class-card";
    button.dataset.role = id;
    button.style.setProperty("--role", role.color);
    button.innerHTML = `<span class="class-symbol" aria-hidden="true">${role.symbol}</span><span>
      <span class="class-name">${role.name}</span><span class="class-description">${role.description}</span></span>`;
    button.addEventListener("click", () => select(id));
    ui.classes.append(button);
  }
  select(selection);
}

function select(id) {
  selection = id;
  for (const card of ui.classes.children) card.setAttribute("aria-pressed", String(card.dataset.role === id));
}

function clearControls() {
  keys.clear();
  taps.clear();
  pointers.clear();
  joystick.id = null;
  joystick.x = 0;
  joystick.y = 0;
  ui.nub.style.transform = "";
}

function launch(roleId) {
  clearControls();
  game = createGame(roleId);
  paused = false;
  previousPhase = "";
  lastTime = 0;
  accumulated = 0;
  ui.lobby.hidden = true;
  ui.arena.hidden = false;
  ui.panel.hidden = true;
  ui.role.textContent = game.role.name;
  ui["skill-label"].textContent = SKILL_LABELS[roleId];
  ui.skill.setAttribute("aria-label", `职业技能 ${game.role.skill.name}`);
  ui.attack.setAttribute("aria-label", `普攻 ${game.role.attack.name}`);
  scene.reset();
  onPhaseChange();
  updateHud();
  ui["begin-wave"].focus({ preventScroll: true });
  if (!frame) frame = requestAnimationFrame(update);
}

function beginDefense() {
  if (game?.phase !== "camp" || paused) return;
  game.player.attack = 0;
  game.player.skill = 0;
  game.player.dodge = 0;
  game.player.evade = 0;
  game.player.cast = null;
  game.bolts = [];
  game.drone = null;
  startWave(game);
  ui.world.focus({ preventScroll: true });
}

function returnToLobby() {
  clearControls();
  game = null;
  paused = false;
  ui.arena.hidden = true;
  ui.lobby.hidden = false;
  ui.classes.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
}

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function option(label, action, { description = "", primary = false, disabled = false } = {}) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = primary ? "primary" : "secondary";
  button.textContent = label;
  if (description) {
    const text = document.createElement("small");
    text.textContent = description;
    button.append(text);
  }
  button.disabled = disabled;
  button.addEventListener("click", action);
  return button;
}

function panel(tag, title, detail, options) {
  ui["panel-tag"].textContent = tag;
  ui["panel-title"].textContent = title;
  ui["panel-detail"].textContent = detail;
  ui["panel-options"].replaceChildren(...options);
  ui.panel.hidden = false;
  options.find(button => !button.disabled)?.focus({ preventScroll: true });
}

function togglePause() {
  if (!game || (!paused && !["camp", "wave", "salvage"].includes(game.phase))) return;
  paused = !paused;
  clearControls();
  if (paused) {
    panel("休整", "已暂停", "战斗计时暂停。", [
      option("继续", togglePause, { primary: true }),
      option("返回职业选择", returnToLobby),
    ]);
  } else {
    ui.panel.hidden = true;
    ui.pause.focus({ preventScroll: true });
  }
}

function onPhaseChange() {
  previousPhase = game.phase;
  ui["camp-ready"].hidden = game.phase !== "camp";
  if (game.phase === "wave") ui.panel.hidden = true;
  if (game.phase === "intermission") {
    clearControls();
    const choices = Object.entries(UPGRADES).map(([id, upgrade]) => option(
      upgrade.cost ? `${upgrade.name} · ${upgrade.cost} 废料` : upgrade.name,
      () => {
        chooseUpgrade(game, id);
        ui.panel.hidden = true;
      },
      { description: upgrade.description, primary: !upgrade.cost, disabled: game.scrap < upgrade.cost },
    ));
    panel(`第 ${game.wave} 波结束`, "整备营地", `剩余废料 ${game.scrap}。选一项补给，开始下一波。`, choices);
  }
  if (game.phase === "won" || game.phase === "lost") {
    clearControls();
    const won = game.phase === "won";
    const title = won ? "天亮了" : game.fire.hp <= 0 ? "营火熄灭了" : "你倒在夜雾里";
    const firePercent = Math.round(100 * game.fire.hp / FIRE.maxHp);
    panel(won ? "守夜完成" : "守夜结束", title, `第 ${game.wave} / ${WAVES.length} 波 · 击退 ${game.kills} · 营火剩余 ${firePercent}%`, [
      option("再玩一次", () => launch(game.roleId), { primary: true }),
      option("换个职业", returnToLobby),
    ]);
  }
}

function updateHud() {
  const player = game.player;
  setText(ui["health-text"], `${player.hp}/${game.role.hp}`);
  ui.health.style.width = `${100 * player.hp / game.role.hp}%`;
  setText(ui["fire-text"], `${game.fire.hp}/${FIRE.maxHp}`);
  ui["fire-health"].style.width = `${100 * game.fire.hp / FIRE.maxHp}%`;
  const remaining = game.wave ? WAVES[game.wave - 1].pattern.length - game.spawnIndex + game.enemies.length : 0;
  setText(ui.wave, game.wave ? `第 ${game.wave} / ${WAVES.length} 波 · ${remaining} 只` : "松径露营地");
  setText(ui.salvage, `废料 ${game.scrap}`);
  const notice = game.phase === "salvage" ? `收集废料 · ${Math.ceil(game.salvageTime)} 秒` :
    game.phase === "wave" && game.waveTime < 2.5 ? WAVES[game.wave - 1].name : "";
  setText(ui.notice, notice);
  for (const [id, timer, ready] of [["skill", player.skill, "K"], ["dodge", player.dodge, "␣"]]) {
    ui[id].classList.toggle("cooldown", timer > 0);
    setText(ui[`${id}-cd`], timer > 0 ? `${Math.ceil(timer)}s` : ready);
  }
}

function held(action) {
  for (const code of keys) if (KEYMAP[code] === action) return true;
  for (const pointer of pointers.values()) if (pointer === action) return true;
  return false;
}

function inputSnapshot() {
  const input = {
    x: clamp(Number(held("right")) - Number(held("left")) + joystick.x, -1, 1),
    y: clamp(Number(held("down")) - Number(held("up")) + joystick.y, -1, 1),
    attack: held("attack") || taps.has("attack"),
    skill: held("skill") || taps.has("skill"),
    dodge: taps.has("dodge"),
  };
  taps.clear();
  return input;
}

function update(timestamp) {
  frame = 0;
  if (!game) return;
  if (!lastTime) lastTime = timestamp;
  if (!paused) {
    accumulated += Math.min(0.10, (timestamp - lastTime) / 1000);
    while (accumulated >= STEP) {
      tick(game, STEP, inputSnapshot());
      accumulated -= STEP;
    }
  }
  lastTime = timestamp;
  if (previousPhase !== game.phase) onPhaseChange();
  updateHud();
  scene.draw(game);
  frame = requestAnimationFrame(update);
}

function updateStick(event) {
  const box = ui.stick.getBoundingClientRect();
  const x = event.clientX - box.left - box.width / 2;
  const y = event.clientY - box.top - box.height / 2;
  const length = Math.hypot(x, y);
  const radius = box.width * 0.32;
  const factor = length <= 4 ? 0 : 1 / Math.max(radius, length);
  joystick.x = x * factor;
  joystick.y = y * factor;
  ui.nub.style.transform = `translate(${joystick.x * radius}px, ${joystick.y * radius}px)`;
}

ui.stick.addEventListener("pointerdown", event => {
  if (joystick.id !== null) return;
  event.preventDefault();
  joystick.id = event.pointerId;
  ui.stick.setPointerCapture(event.pointerId);
  updateStick(event);
});
ui.stick.addEventListener("pointermove", event => {
  if (event.pointerId === joystick.id) updateStick(event);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  ui.stick.addEventListener(type, event => {
    if (event.pointerId !== joystick.id) return;
    joystick.id = null;
    joystick.x = 0;
    joystick.y = 0;
    ui.nub.style.transform = "";
  });
}

for (const button of ui.controls.querySelectorAll("[data-action]")) {
  const action = button.dataset.action;
  button.addEventListener("pointerdown", event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, action);
    taps.add(action);
  });
  button.addEventListener("click", event => {
    if (event.detail === 0) taps.add(action);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, event => pointers.delete(event.pointerId));
  }
}

window.addEventListener("keydown", event => {
  if (!game) return;
  if (event.code === "Escape" && !event.repeat) togglePause();
  if (event.code === "Enter" && event.target !== ui["begin-wave"]) beginDefense();
  if (paused || !ui.panel.hidden || !Object.hasOwn(KEYMAP, event.code)) return;
  if (event.code === "Space" && event.target === ui["begin-wave"]) return;
  event.preventDefault();
  keys.add(event.code);
  if (!event.repeat) taps.add(KEYMAP[event.code]);
});
window.addEventListener("keyup", event => keys.delete(event.code));
window.addEventListener("blur", clearControls);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game && !paused) togglePause();
});
ui.start.addEventListener("click", () => launch(selection));
ui["begin-wave"].addEventListener("click", beginDefense);
ui.pause.addEventListener("click", togglePause);
classCards();
