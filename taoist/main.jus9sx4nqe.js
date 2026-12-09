import { dotnet } from "./_framework/dotnet.js";
import { Arena } from "./arena.js";

const byId = id => document.getElementById(id);
const ui = Object.fromEntries([...document.querySelectorAll("[id]")].map(el => [el.id, el]));
const seen = new Map();
const text = (element, value) => {
  if (seen.get(element) === value) return;
  seen.set(element, value);
  element.textContent = value;
};
const element = (tag, value, css) => {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (css) node.className = css;
  return node;
};
const click = (name, run) => {
  const button = element("button", name);
  button.type = "button";
  button.addEventListener("click", run);
  return button;
};
const append = (parent, ...children) => { parent.append(...children); return parent; };
const percent = (element, value) => { element.style.width = `${Math.min(100, Math.max(0, value))}%`; };
const arena = new Arena(ui.map);
const keys = new Set();
let pointerAttack = false;
let mapPointer = null;
let selectedBranch = 1;
let selectedTalent = "skill";
let frame;
let gameApi;

function refresh(state) {
  ui.field.classList.toggle("camp", state.camp);
  ui.camp.hidden = !state.camp;
  text(ui.place, state.camp ? "松径露营地" : state.cleared ? "雾松步道 · 已清理" : "雾松步道");
  text(ui.level, `道士 · ${state.level} 级`);
  text(ui.xp, `经验 ${state.xp}/${state.xpTarget}`);
  text(ui.target, state.cleared ? "已清理 · 拾取战利品" : `剩余敌人 ${state.enemies.filter(e => e.life > 0).length}`);
  text(ui.status, state.status);
  text(ui.life, `生命 ${state.life}/${state.maxLife}`);
  text(ui.energy, `能量 ${Math.floor(state.energy)}/100`);
  text(ui["skill-name"], state.skill);
  text(ui["gear-count"], String(state.bagCount));
  text(ui["talent-count"], String(state.points));
  percent(ui["life-fill"], 100 * state.life / state.maxLife);
  percent(ui["energy-fill"], state.energy);
  ui.home.disabled = state.camp;
  ui.attack.disabled = state.camp || state.down;
  ui.skill.disabled = state.camp || state.down || state.energy < state.cost;
  ui.pickup.disabled = state.camp || state.down;
  ui.attack.classList.toggle("held", pointerAttack || keys.has("KeyJ"));
  ui.talents.classList.toggle("ready", state.points > 0);
}

function gearItem(item, title, index) {
  const card = element("article", "", "item");
  const heading = element("h3", item ? (title ? title + " · " : "") + item.name : title + " · 空");
  if (!item) return append(card, heading);
  heading.style.color = item.color;
  append(card, heading, element("p", `${item.quality} · 攻击 +${item.damage} · 护甲 +${item.armor} · 专精 +${item.skill}`));
  if (index === undefined) return card;
  const bag = JSON.parse(gameApi.Inventory());
  const old = item.slot === 0 ? bag.hand : bag.coat;
  const signed = v => v > 0 ? "+"+v : v;
  append(card, element("p", `装备后攻击 ${signed(item.damage-(old?.damage||0))} · 护甲 ${signed(item.armor-(old?.armor||0))} · 专精 ${signed(item.skill-(old?.skill||0))}`));
  const actions = element("div", "", "item-actions");
  return append(card, append(actions,
    click("穿戴", () => { gameApi.Equip(index); showGear(); }),
    click("丢弃", () => { gameApi.Discard(index); showGear(); })));
}

function showGear() {
  const inventory = JSON.parse(gameApi.Inventory());
  const state = JSON.parse(gameApi.Advance(0,0,0,false));
  const equipment = append(element("div","","equip-grid"), gearItem(inventory.hand,"主手"), gearItem(inventory.coat,"护具"));
  const summary = element("p", `普攻 ${state.attack} · 技能 ${state.spell} · 护甲 ${state.armor}`);
  const heading = element("h3", `背包 ${state.bagCount}/${state.bagLimit}`);
  ui["sheet-body"].replaceChildren(equipment, summary, heading);
  if (!inventory.items.length)
    ui["sheet-body"].append(element("p", "还没有装备。靠近步道上的发光物品，再点拾取。"));
  inventory.items.forEach((item, index) => ui["sheet-body"].append(gearItem(item,"",index)));
}

function showTalents() {
  const tree = JSON.parse(gameApi.Tree());
  const branchTabs = element("div","","branch-tabs");
  const nodes = element("div","","node-grid");
  tree.branches.forEach((branch, i) => {
    const button = click(branch.title, () => {
      selectedBranch=i; selectedTalent=branch.nodes[0].id; showTalents();
    });
    button.setAttribute("aria-pressed", String(i === selectedBranch));
    branchTabs.append(button);
  });
  const branch = tree.branches[selectedBranch];
  const selected = branch.nodes.find(node => node.id === selectedTalent) || branch.nodes[0];
  branch.nodes.forEach(node => {
    const button = click(`${node.name} ${node.hard}/${node.cap}`, () => {
      selectedTalent=node.id; showTalents();
    });
    button.setAttribute("aria-pressed", String(node.id === selected.id));
    nodes.append(button);
  });
  const state = {
    0: "可分配",
    2: "硬点已满",
    3: `下一点需要角色 ${selected.level} 级`,
    4: `前置需要「${selected.missing}」至少 1 硬点`,
    5: "技能点已用完",
  }[selected.block] ?? "暂时无法分配";
  const detail = append(element("article", "", "talent-detail"),
    element("h3", selected.name),
    element("p", selected.description),
    element("p", `硬点 ${selected.hard}/${selected.cap} · 装备 +${selected.bonus} · 有效 ${selected.hard+selected.bonus}`),
    element("p", selected.needs.length ? `前置 ${selected.needs.join("、")} · ${state}` : state, selected.block === 0 ? "usable" : ""));
  const spend = click("投入 1 点", () => { gameApi.Spend(selected.id); showTalents(); });
  spend.disabled = selected.block !== 0;
  detail.append(spend);
  ui["sheet-body"].replaceChildren(element("p", `角色 ${tree.level} 级 · 可用 ${tree.points} 点`),branchTabs,nodes,detail);
  if (tree.alternative) {
    const bind = click(tree.bound ? "换回引雷阵" : "绑定定风印", () => { gameApi.Act("bind"); showTalents(); });
    bind.disabled = !tree.ready;
    ui["sheet-body"].append(bind);
  }
}

function openSheet(title, content) {
  pointerAttack = false;
  keys.clear();
  gameApi.Act("pause");
  text(ui["sheet-title"], title);
  content();
  if (!ui.sheet.open) ui.sheet.showModal();
}

function bindInput() {
  ui.depart.addEventListener("click", () => gameApi.Act("depart"));
  ui.home.addEventListener("click", () => gameApi.Act("return"));
  ui.skill.addEventListener("click", () => gameApi.Act("skill"));
  ui.pickup.addEventListener("click", () => gameApi.Act("pickup"));
  ui.gear.addEventListener("click", () => openSheet("装备与背包", showGear));
  ui.talents.addEventListener("click", () => openSheet("天赋", showTalents));
  ui.close.addEventListener("click", () => ui.sheet.close());
  ui.sheet.addEventListener("close", () => gameApi.Act("resume"));

  const move = event => {
    const point = arena.point(event.clientX,event.clientY);
    gameApi.Move(point.x,point.y);
  };
  ui.map.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    mapPointer = event.pointerId;
    ui.map.setPointerCapture(event.pointerId);
    move(event);
  });
  ui.map.addEventListener("pointermove", event => { if (event.pointerId === mapPointer) move(event); });
  for (const name of ["pointerup","pointercancel","lostpointercapture"])
    ui.map.addEventListener(name, () => { mapPointer = null; });

  ui.attack.addEventListener("pointerdown", event => {
    pointerAttack = true;
    ui.attack.setPointerCapture(event.pointerId);
    gameApi.Act("attack");
  });
  for (const name of ["pointerup","pointercancel","lostpointercapture"])
    ui.attack.addEventListener(name, () => { pointerAttack = false; });
  ui.attack.addEventListener("click", event => { if (event.detail === 0) gameApi.Act("attack"); });

  window.addEventListener("keydown", event => {
    if (ui.sheet.open) return;
    const {code} = event;
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyW","KeyA","KeyS","KeyD","KeyJ","KeyK","KeyE","KeyI","KeyT"].includes(code))
      event.preventDefault();
    keys.add(code);
    if (event.repeat) return;
    if (code === "KeyK") gameApi.Act("skill");
    if (code === "KeyE") gameApi.Act("pickup");
    if (code === "KeyI") openSheet("装备与背包", showGear);
    if (code === "KeyT") openSheet("天赋", showTalents);
  });
  window.addEventListener("keyup", event => keys.delete(event.code));
  window.addEventListener("blur", () => { keys.clear(); pointerAttack=false; });
}

function animate(now) {
  const pressed = (...codes) => codes.some(key => keys.has(key)) ? 1 : 0;
  const dx = pressed("KeyD","ArrowRight") - pressed("KeyA","ArrowLeft");
  const dy = pressed("KeyS","ArrowDown") - pressed("KeyW","ArrowUp");
  const dt = frame === undefined ? 0 : (now-frame)/1000;
  frame = now;
  const state = JSON.parse(gameApi.Advance(dt, dx, dy, pointerAttack || keys.has("KeyJ")));
  refresh(state);
  arena.draw(state, now/1000);
  requestAnimationFrame(animate);
}

try {
  const [runtime, response] = await Promise.all([dotnet.create(), fetch("./taoist.json")]);
  if (!response.ok) throw new Error("试玩数据暂时不可用");
  const exports = await runtime.getAssemblyExports(runtime.getConfig().mainAssemblyName);
  gameApi = exports.Trial;
  const seed = new URLSearchParams(location.search).get("seed");
  await runtime.runMain();
  gameApi.Start(await response.text(), seed && /^\d{1,9}$/.test(seed) ? Number(seed) : (Math.random()*2000000000)|0);
  bindInput();
  ui.depart.disabled = ui.gear.disabled = ui.talents.disabled = false;
  text(ui.depart,"出发 · 雾松步道");
  requestAnimationFrame(animate);
} catch (error) {
  console.error(error);
  ui["load-error"].hidden = false;
  text(ui["load-error"], "试玩加载失败，可以刷新重试。");
  ui.depart.disabled = false;
  text(ui.depart,"重新加载");
  ui.depart.addEventListener("click", () => location.reload());
}
