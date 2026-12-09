import { BAG_LIMIT, QUALITY, SLOT_NAMES } from "./content.mjs?v=5";
import { ATTRIBUTES, MOD_LABELS, actionStats, mitigation, stats, talentBranches, talentTree } from "./growth.mjs?v=5";
import { allocate, bindSkill, drop, equip, respec, talentRule, train, unequip } from "./simulation.mjs?v=5";

const TITLES = { gear: "装备", attributes: "人物", talents: "天赋树" };
const MARKS = { weapon: "⌁", shell: "▱", charm: "◇" };
const number = value => Number(value.toFixed(2));

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, action, className = "secondary") {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function values(game, total = stats(game)) {
  const basic = actionStats(game, "attack", total);
  const skill = actionStats(game, "skill", total);
  return [
    ["普攻单击", basic.damage], ["普攻每秒", number(basic.damage / basic.interval)],
    ["技能单击", skill.damage], ["技能冷却", number(skill.interval), " 秒"], ["技能消耗", skill.cost],
    ["生命上限", total.hp], ["护甲", total.armor], ["能量上限", total.energy], ["勘探", total.survey],
    ["每秒回能", number(total.regen)],
  ];
}

function changes(before, after) {
  return before.flatMap(([label, value, unit = ""], index) => {
    const other = after[index][1];
    if (value === other) return [];
    const row = element("div", "value-row");
    row.append(element("span", "", label), element("strong", "", `${value}${unit} → ${other}${unit}`));
    const favorable = label === "技能冷却" || label === "技能消耗" ? other < value : other > value;
    row.dataset.change = favorable ? "gain" : "loss";
    return row;
  });
}

export function makeCharacterPanel(root) {
  const ui = id => root.querySelector("#" + id);
  let game, selectedItem, selectedTalent;
  let tab = "gear";
  let branch = "attack";
  const edges = ui("talent-edges");

  function code(name, prefix) {
    const icon = element("span", prefix, name);
    icon.setAttribute("aria-hidden", "true");
    return icon;
  }

  function pickItem(kind, id) {
    selectedItem = { kind, id };
    renderGear();
    ui("item-detail").scrollIntoView({ block: "nearest" });
  }

  function detailGear(item, equipped) {
    const detail = ui("item-detail");
    if (!item) {
      detail.replaceChildren(element("p", "panel-hint", "选择一个槽位或背包物品，查看属性和换装差值。"));
      return;
    }
    const quality = QUALITY[item.quality];
    const header = element("header", "detail-header");
    const title = element("h3", "", item.name);
    title.style.color = quality.color;
    header.append(title, element("p", "panel-hint",
      `${quality.name} · ${SLOT_NAMES[item.slot]} · 物品 Lv.${item.itemLevel}${equipped ? " · 已装备" : ""}${item.calibration ? " · " + item.calibration : ""}`));
    const mods = element("div", "item-mods");
    for (const [key, value] of Object.entries(item.mods)) {
      if (!value) continue;
      const [label, unit] = MOD_LABELS[key];
      mods.append(element("span", "", `${label} +${value}${unit}`));
    }
    const children = [header, mods];
    const current = game.equipment[item.slot];
    const actions = element("div", "detail-actions");
    if (equipped) {
      const remove = button("卸下", () => {
        if (unequip(game, item.slot)) pickItem("bag", item.id);
      }, "primary");
      remove.disabled = game.bag.length >= BAG_LIMIT;
      if (remove.disabled) children.push(element("p", "panel-hint", "背包已满"));
      actions.append(remove);
    } else {
      const compare = element("div", "compare");
      compare.append(element("p", "panel-hint", current ? "对比 " + current.name : "与空槽比较"));
      const differences = changes(values(game), values(game, stats(game, { ...game.equipment, [item.slot]: item })));
      compare.append(...differences);
      if (!differences.length) compare.append(element("p", "panel-hint", "战斗面板数值相同"));
      children.push(compare);
      actions.append(button("装备", () => {
        if (equip(game, item.id)) pickItem("slot", item.slot);
      }, "primary"), button("放到地上", () => {
        drop(game, item.id);
        selectedItem = undefined;
        renderGear();
      }));
    }
    detail.replaceChildren(...children, actions);
  }

  function renderGear() {
    const slots = Object.entries(SLOT_NAMES).map(([slot, label]) => {
      const item = game.equipment[slot];
      const node = button("", () => pickItem("slot", slot), "loadout-slot");
      node.setAttribute("aria-pressed", String(selectedItem?.kind === "slot" && selectedItem.id === slot));
      node.dataset.quality = item?.quality ?? "empty";
      node.append(code(MARKS[slot], "gear-mark"), element("span", "slot-label", label), element("strong", "", item?.name ?? "空槽"));
      return node;
    });
    ui("equipment").replaceChildren(...slots);
    ui("bag-title").textContent = `背包 ${game.bag.length}/${BAG_LIMIT}`;
    const items = Array.from({ length: BAG_LIMIT }, (_, index) => {
      const item = game.bag[index];
      if (!item) return element("i", "pack-slot empty");
      const node = button("", () => pickItem("bag", item.id), "pack-slot");
      node.dataset.quality = item.quality;
      node.setAttribute("aria-label", item.name + " · " + QUALITY[item.quality].name);
      node.setAttribute("aria-pressed", String(selectedItem?.kind === "bag" && selectedItem.id === item.id));
      node.append(code(MARKS[item.slot], "gear-mark"), element("small", "", String(item.itemLevel)));
      return node;
    });
    ui("items").replaceChildren(...items);
    const selected = selectedItem?.kind === "slot" ? game.equipment[selectedItem.id]
      : game.bag.find(item => item.id === selectedItem?.id);
    detailGear(selected, selectedItem?.kind === "slot");
  }

  function renderAttributes() {
    const total = stats(game);
    const rows = values(game, total).filter(([label]) => ["普攻单击", "技能单击", "生命上限", "能量上限", "勘探"].includes(label));
    rows.push(["护甲减伤", Math.round(100 * (1 - mitigation(total.armor))), "%"]);
    ui("inventory-stats").replaceChildren(...rows.map(([label, value, unit = ""]) => {
      const tile = element("div", "stat-tile");
      tile.append(element("small", "", label), element("strong", "", `${value}${unit}`));
      return tile;
    }));
    ui("attribute-title").textContent = `属性点 ${game.attributePoints}`;
    ui("attributes").replaceChildren(...Object.entries(ATTRIBUTES).map(([key, attribute]) => {
      const row = element("div", "attribute-row");
      const label = element("div");
      label.append(element("strong", "", attribute.name), element("small", "", attribute.description));
      const add = button("+", () => {
        if (allocate(game, key)) renderAttributes();
      }, "point-button");
      add.setAttribute("aria-label", "提升" + attribute.name);
      add.disabled = !game.attributePoints;
      row.append(label, element("strong", "attribute-number", String(game.attributes[key])), add);
      return row;
    }));
    const spent = Object.values(game.ranks).some(Boolean) || Object.values(game.attributes).some(Boolean);
    ui("respec").disabled = game.areaId !== "camp" || !spent;
    ui("respec-note").textContent = game.areaId === "camp" ? "重置可收回已用点数。" : "回营后可重置点数。";
  }

  function drawEdges() {
    if (!game || root.hidden || tab !== "talents") return;
    const rect = edges.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = Math.min(2, devicePixelRatio || 1);
    edges.width = Math.round(rect.width * scale);
    edges.height = Math.round(rect.height * scale);
    const ctx = edges.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const tree = talentTree(game.roleId);
    const nodes = new Map([...ui("talent-nodes").children].map(node => [node.dataset.node, node.getBoundingClientRect()]));
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    for (const [id, box] of nodes) {
      for (const parent of tree[id].needs ?? []) {
        const from = nodes.get(parent);
        if (!from) continue;
        const x = from.left + from.width / 2 - rect.left;
        const y = from.bottom - rect.top;
        const tx = box.left + box.width / 2 - rect.left;
        const ty = box.top - rect.top;
        const guide = (y + ty) / 2;
        ctx.strokeStyle = game.ranks[parent] ? "#78ceb7" : "#73938e";
        ctx.setLineDash(game.ranks[parent] ? [] : [3, 4]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, guide);
        ctx.lineTo(tx, guide);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
    }
  }

  function inspectTalent(id, tree, branches) {
    const rule = tree[id];
    const rank = game.ranks[id];
    const blocked = talentRule(game, id, tree);
    const currentTier = rank >= rule.max ? "已满级" : `下一点需角色 Lv.${rule.level + rank}`;
    const header = element("header", "detail-header");
    header.append(element("h3", "", rule.name), element("p", "panel-hint", `硬点 ${rank}/${rule.max} · ${currentTier}`));
    const children = [header, element("p", "talent-effect", rule.description)];
    if (rule.needs?.length) {
      const requirements = element("div", "prerequisites");
      requirements.append(element("span", "", "前置"));
      for (const key of rule.needs) {
        const jump = button(tree[key].name, () => {
          branch = branches.find(page => page.nodes.includes(key)).id;
          selectedTalent = key;
          renderTalents();
        }, "requirement");
        jump.dataset.met = String(game.ranks[key] > 0);
        jump.insertAdjacentText("afterbegin", game.ranks[key] ? "✓ " : "↗ ");
        requirements.append(jump);
      }
      children.push(requirements);
    }
    if (rank < rule.max) {
      const proposed = { ...game, ranks: { ...game.ranks, [id]: rank + 1 } };
      const preview = changes(values(game), values(proposed));
      if (preview.length) {
        const rows = element("div", "talent-preview");
        rows.append(...preview);
        children.push(rows);
      }
    }
    const actions = element("div", "detail-actions");
    const add = button("投入 1 点", () => {
      if (train(game, id)) renderTalents();
    }, "primary");
    add.disabled = Boolean(blocked);
    actions.append(add, element("span", "panel-hint", blocked || "现在可学习"));
    if (id === "skill" || (id === "auxiliary" && rank > 0)) {
      const bound = game.boundSkill === id;
      const name = game.role[id].name;
      const swap = button(bound ? `已绑定 ${name}` : `绑定 ${name}`, () => {
        if (bindSkill(game, id)) renderTalents();
      });
      swap.disabled = bound;
      actions.append(swap);
    }
    ui("talent-detail").replaceChildren(...children, actions);
  }

  function renderTalents() {
    const tree = talentTree(game.roleId);
    const branches = talentBranches(game.roleId);
    const current = branches.find(page => page.id === branch);
    if (!current.nodes.includes(selectedTalent)) selectedTalent = current.nodes[0];
    ui("points-title").textContent = `天赋点 ${game.points}`;
    const bonus = stats(game).skillLevel;
    const active = game.role[game.boundSkill].name;
    ui("skill-bonus").textContent = `技能槽 · ${active}${bonus ? " · 装备专精 +" + bonus : ""}`;
    ui("branch-tabs").replaceChildren(...branches.map(page => {
      const entry = button(page.name, () => {
        branch = page.id;
        renderTalents();
        ui("branch-tabs").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      }, "branch-button");
      entry.dataset.branch = page.id;
      entry.setAttribute("aria-pressed", String(page.id === branch));
      return entry;
    }));
    ui("talent-nodes").replaceChildren(...current.nodes.map(id => {
      const rule = tree[id];
      const rank = game.ranks[id];
      const node = button("", () => {
        selectedTalent = id;
        renderTalents();
        ui("talent-nodes").querySelector(`[data-node="${id}"]`).focus({ preventScroll: true });
        ui("talent-detail").scrollIntoView({ block: "nearest" });
      }, "talent-node");
      node.dataset.node = id;
      const locked = game.level < rule.level || (rule.needs ?? []).some(key => !game.ranks[key]);
      node.dataset.state = rank ? "learned" : locked ? "locked" : "ready";
      node.setAttribute("aria-pressed", String(selectedTalent === id));
      node.setAttribute("aria-label", `${rule.name} · ${rank}/${rule.max} · ${locked ? "未解锁" : "已解锁"}`);
      node.append(code(rule.mark, "talent-mark"), element("strong", "", rule.name),
        element("small", "", `Lv.${rule.level} · ${rank}/${rule.max}`));
      return node;
    }));
    drawEdges();
    inspectTalent(selectedTalent, tree, branches);
  }

  function render() {
    ui("inventory-title").textContent = TITLES[tab];
    ui("inventory-role").textContent = `${game.role.name} · Lv.${game.level}`;
    for (const node of ui("inventory-tabs").children) {
      const selected = tab === node.dataset.tab;
      node.setAttribute("aria-pressed", String(selected));
      ui(node.dataset.tab + "-page").hidden = !selected;
    }
    if (tab === "gear") renderGear();
    if (tab === "attributes") renderAttributes();
    if (tab === "talents") renderTalents();
  }

  function select(page) {
    tab = page;
    root.querySelector(".inventory").scrollTop = 0;
    render();
  }

  ui("inventory-tabs").addEventListener("click", event => {
    const selected = event.target.closest("[data-tab]");
    if (selected) select(selected.dataset.tab);
  });
  ui("respec").addEventListener("click", () => { if (respec(game)) renderAttributes(); });
  new ResizeObserver(drawEdges).observe(ui("skills"));
  return {
    get tab() { return tab; },
    show(currentGame, page) {
      if (game !== currentGame) {
        game = currentGame;
        branch = "attack";
        selectedTalent = undefined;
        selectedItem = undefined;
      }
      root.hidden = false;
      select(page);
    },
  };
}
