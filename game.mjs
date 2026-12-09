import { QUALITY, ROLES, SKILLS, SLOT_NAMES } from "./content.mjs?v=2";
import {
  STEP, clamp, createGame, distance, drink, drop, equip, focus, interact, neededXp, objective,
  replay, returnToCamp, snapshot, stats, tick, train,
} from "./simulation.mjs?v=2";
import { makeScene } from "./scene.mjs?v=2";

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([
  "lobby", "arena", "classes", "start", "start-label", "world", "role", "health-text", "health",
  "level", "xp-text", "xp-bar", "area-label", "quest", "notice", "pause", "attack", "skill",
  "skill-label", "skill-cd", "dodge", "dodge-cd", "potion", "potions", "interact", "interaction",
  "controls", "stick", "nub", "panel", "panel-tag", "panel-title", "panel-detail", "panel-options",
  "inventory", "bag", "unspent", "close-bag", "inventory-stats", "equipment", "points-title", "skills", "bag-title", "items",
].map(id => [id, byId(id)]));
const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  KeyJ: "attack", KeyK: "skill", Space: "dodge", KeyE: "interact", KeyQ: "potion",
};
const SAVE_KEY = "campfire-watch-journey-v2:";
const keys = new Set();
const pointers = new Map();
const taps = new Set();
const joystick = { id: null, x: 0, y: 0 };
const scene = makeScene(ui.world);
let selection = "taoist";
let game = null;
let moveTarget = null;
let lastTime = 0;
let accumulated = 0;
let frame = 0;
let lastSaved = -1;
let shownComplete = false;

function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function load(roleId) {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY + roleId));
    return saved?.version === 2 && saved.roleId === roleId && saved.visits && Array.isArray(saved.bag) ? saved : null;
  } catch {
    return null;
  }
}

function save() {
  if (!game || game.revision === lastSaved) return;
  lastSaved = game.revision;
  try {
    localStorage.setItem(SAVE_KEY + game.roleId, JSON.stringify(snapshot(game)));
  } catch {
    // Play can continue if browser storage is unavailable.
  }
}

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
  const saved = load(id);
  text(ui["start-label"], saved ? `继续探索 · Lv. ${saved.level}` : "进入营地");
}

function clearControls() {
  keys.clear();
  taps.clear();
  pointers.clear();
  joystick.id = null;
  joystick.x = 0;
  joystick.y = 0;
  moveTarget = null;
  ui.nub.style.transform = "";
}

function launch() {
  clearControls();
  game = createGame(selection, load(selection));
  lastSaved = -1;
  shownComplete = game.complete;
  lastTime = 0;
  accumulated = 0;
  ui.lobby.hidden = true;
  ui.arena.hidden = false;
  ui.panel.hidden = true;
  ui.inventory.hidden = true;
  text(ui["skill-label"], game.role.skillLabel);
  ui.skill.setAttribute("aria-label", `职业技能 ${game.role.skill.name}`);
  ui.attack.setAttribute("aria-label", `普攻 ${game.role.attack.name}`);
  scene.reset();
  updateHud();
  ui.world.focus({ preventScroll: true });
  if (!frame) frame = requestAnimationFrame(update);
}

function returnToLobby() {
  save();
  clearControls();
  game = null;
  ui.arena.hidden = true;
  ui.lobby.hidden = false;
  select(selection);
  ui.classes.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
}

function button(label, action, { primary = false, disabled = false } = {}) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = primary ? "primary" : "secondary";
  node.textContent = label;
  node.disabled = disabled;
  node.addEventListener("click", action);
  return node;
}

function panel(tag, title, detail, options) {
  clearControls();
  text(ui["panel-tag"], tag);
  text(ui["panel-title"], title);
  text(ui["panel-detail"], detail);
  ui["panel-options"].replaceChildren(...options);
  ui.panel.hidden = false;
  options[0]?.focus({ preventScroll: true });
}

function resume() {
  ui.panel.hidden = true;
  ui.world.focus({ preventScroll: true });
}

function home() {
  returnToCamp(game);
  resume();
}

function togglePause() {
  if (!game || game.phase === "down") return;
  if (!ui.inventory.hidden) return closeBag();
  if (!ui.panel.hidden) return resume();
  const actions = [button("继续探索", resume, { primary: true })];
  if (game.areaId !== "camp") actions.push(button("返回营地补给", home));
  if (game.complete && game.areaId === "camp") {
    actions.push(button("再次调查 · 保留装备", () => {
      replay(game);
      shownComplete = false;
      resume();
    }));
  }
  actions.push(button("保存并返回职业选择", returnToLobby));
  panel("行动暂停", "休整片刻", "返回营地可恢复生命和基础药剂。", actions);
}

function itemStats(item) {
  return [["power", "伤害"], ["hp", "生命"], ["armor", "护甲"]]
    .filter(([key]) => item[key]).map(([key, label]) => `${label} +${item[key]}`).join(" · ");
}

function note(container, label, secondary, color) {
  const title = document.createElement("strong");
  const desc = document.createElement("small");
  title.textContent = label;
  if (color) title.style.color = color;
  desc.textContent = secondary;
  container.append(title, desc);
}

function renderBag() {
  const current = stats(game);
  text(ui["inventory-stats"], `Lv. ${game.level} ${game.role.name} · 生命 ${current.hp} · 伤害 +${current.power} · 护甲 ${current.armor}`);
  const equipment = Object.entries(SLOT_NAMES).map(([slot, label]) => {
    const item = game.equipment[slot];
    const card = document.createElement("div");
    card.className = "equip-card";
    note(card, item?.name ?? "空", item ? label + " · " + itemStats(item) : label, item && QUALITY[item.quality].color);
    return card;
  });
  ui.equipment.replaceChildren(...equipment);
  text(ui["points-title"], `技能点 ${game.points}`);
  ui.skills.replaceChildren(...Object.entries(SKILLS).map(([key, skill]) => {
    const card = button("", () => { train(game, key); renderBag(); }, { disabled: game.points === 0 });
    note(card, `${skill.name} · ${game.ranks[key]} 级`, skill.description);
    return card;
  }));
  text(ui["bag-title"], `背包 ${game.bag.length} / 14`);
  const items = game.bag.map(item => {
    const row = document.createElement("div");
    row.className = "item-row";
    const info = document.createElement("div");
    const quality = QUALITY[item.quality];
    note(info, item.name, `${quality.name} · ${SLOT_NAMES[item.slot]} · ${itemStats(item)}`, quality.color);
    const previous = game.equipment[item.slot];
    if (previous) {
      const diff = document.createElement("small");
      diff.textContent = "当前 " + previous.name + " · " + itemStats(previous);
      info.append(diff);
    }
    row.append(info, button("装备", () => { equip(game, item.id); renderBag(); }),
      button("放下", () => { drop(game, item.id); renderBag(); }));
    return row;
  });
  if (!items.length) {
    const hint = document.createElement("p");
    hint.textContent = "靠近掉落后，点拾取。";
    items.push(hint);
  }
  ui.items.replaceChildren(...items);
}

function openBag() {
  if (!game || !ui.panel.hidden || game.phase !== "play") return;
  clearControls();
  renderBag();
  ui.inventory.hidden = false;
  ui["close-bag"].focus({ preventScroll: true });
}

function closeBag() {
  ui.inventory.hidden = true;
  ui.world.focus({ preventScroll: true });
}

function updateHud() {
  const player = game.player;
  const maximum = stats(game).hp;
  const threshold = neededXp(game.level);
  text(ui.role, game.role.name);
  text(ui["health-text"], `${player.hp}/${maximum}`);
  ui.health.style.width = `${100 * player.hp / maximum}%`;
  text(ui.level, `Lv. ${game.level}`);
  text(ui["xp-text"], `${game.xp}/${threshold} XP`);
  ui["xp-bar"].style.width = `${100 * game.xp / threshold}%`;
  text(ui["area-label"], game.area.name);
  text(ui.quest, objective(game).text);
  text(ui.potions, String(game.potions));
  ui.potion.disabled = player.hp >= maximum || !game.potions;
  ui.unspent.hidden = !game.points;
  text(ui.unspent, String(game.points));
  const target = focus(game);
  ui.interact.hidden = !target;
  text(ui.interaction, target?.name ?? "");
  text(ui.notice, game.notice?.until > game.time ? game.notice.text : "");
  for (const [id, timer, ready] of [["skill", player.skill, "K"], ["dodge", player.dodge, "空格"]]) {
    ui[id].classList.toggle("cooldown", timer > 0);
    text(ui[`${id}-cd`], timer > 0 ? `${Math.ceil(timer)}s` : ready);
  }
}

function held(action) {
  for (const code of keys) if (KEYMAP[code] === action) return true;
  for (const pointer of pointers.values()) if (pointer === action) return true;
  return false;
}

function inputSnapshot() {
  let x = clamp(Number(held("right")) - Number(held("left")) + joystick.x, -1, 1);
  let y = clamp(Number(held("down")) - Number(held("up")) + joystick.y, -1, 1);
  if ((x || y) || (moveTarget && distance(moveTarget, game.player) < 8)) moveTarget = null;
  if (moveTarget) {
    const gap = distance(moveTarget, game.player);
    x = (moveTarget.x - game.player.x) / gap;
    y = (moveTarget.y - game.player.y) / gap;
  }
  const input = {
    x, y, attack: held("attack") || taps.has("attack"), skill: held("skill") || taps.has("skill"), dodge: taps.has("dodge"),
  };
  if (taps.has("potion")) drink(game);
  if (taps.has("interact")) {
    const before = game.visit;
    interact(game);
    if (before !== game.visit) moveTarget = null;
  }
  taps.clear();
  return input;
}

function update(timestamp) {
  frame = 0;
  if (!game) return;
  if (!lastTime) lastTime = timestamp;
  if (ui.panel.hidden && ui.inventory.hidden) {
    accumulated += Math.min(0.10, (timestamp - lastTime) / 1000);
    while (accumulated >= STEP) {
      tick(game, STEP, inputSnapshot());
      accumulated -= STEP;
    }
  }
  lastTime = timestamp;
  if (ui.panel.hidden && game.phase === "down") {
    panel("调查中断", "你倒在夜雾里", "装备、等级和已经击倒的敌人会保留。", [
      button("回营继续", home, { primary: true }), button("返回职业选择", returnToLobby),
    ]);
  } else if (game.complete && !shownComplete) {
    shownComplete = true;
    panel("调查完成", "讯号重新亮起", "观测站恢复通讯。继续捡取战利品，或回营补给后再次调查。", [
      button("留在观测站", resume, { primary: true }), button("返回营地", home),
    ]);
  }
  updateHud();
  scene.draw(game);
  save();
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
    Object.assign(joystick, { id: null, x: 0, y: 0 });
    ui.nub.style.transform = "";
  });
}

ui.world.addEventListener("pointerdown", event => {
  if (event.pointerType !== "mouse" || event.button !== 0) return;
  const box = ui.world.getBoundingClientRect();
  moveTarget = scene.toWorld(event.clientX - box.left, event.clientY - box.top);
});

for (const node of ui.controls.querySelectorAll("[data-action]")) {
  const action = node.dataset.action;
  node.addEventListener("pointerdown", event => {
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, action);
    taps.add(action);
  });
  node.addEventListener("click", event => {
    if (event.detail === 0) taps.add(action);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    node.addEventListener(type, event => pointers.delete(event.pointerId));
  }
}

window.addEventListener("keydown", event => {
  if (!game || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.code === "Escape" && !event.repeat) return togglePause();
  if (event.code === "KeyI" && !event.repeat) return ui.inventory.hidden ? openBag() : closeBag();
  if (!ui.panel.hidden || !ui.inventory.hidden || !Object.hasOwn(KEYMAP, event.code)) return;
  event.preventDefault();
  keys.add(event.code);
  if (!event.repeat) taps.add(KEYMAP[event.code]);
});
window.addEventListener("keyup", event => keys.delete(event.code));
window.addEventListener("blur", clearControls);
window.addEventListener("pagehide", save);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game && ui.panel.hidden && ui.inventory.hidden && game.phase === "play") togglePause();
});
ui.start.addEventListener("click", launch);
ui.pause.addEventListener("click", togglePause);
ui.bag.addEventListener("click", openBag);
ui["close-bag"].addEventListener("click", closeBag);
classCards();
