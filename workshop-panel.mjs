import { BAG_LIMIT, QUALITY, SLOT_NAMES } from "./content.mjs?v=5";
import { MOD_LABELS } from "./growth.mjs?v=5";
import { CALIBRATIONS, CALIBRATION_COST, SCRAP, STASH_LIMIT, calibrate, moveSupply, recoverParts } from "./workshop.mjs?v=5";

function node(tag, label, className) {
  const el = document.createElement(tag);
  el.textContent = label;
  if (className) el.className = className;
  return el;
}

function action(label, click, disabled = false) {
  const el = node("button", label, "secondary");
  el.type = "button";
  el.disabled = disabled;
  el.addEventListener("click", click);
  return el;
}

export function makeWorkshopPanel(root) {
  const ui = id => root.querySelector("#" + id);
  let game, selected, tab = "bag";
  let message = "";
  let confirmRecycle = false;

  function switchTab(next) {
    tab = next;
    selected = undefined;
    confirmRecycle = false;
    message = "";
    render();
  }

  function render() {
    const storing = tab === "bag";
    const list = game[tab];
    ui("workshop-parts").textContent = `配件 ${game.parts}`;
    ui("workshop-bag").textContent = `背包 ${game.bag.length}/${BAG_LIMIT}`;
    ui("workshop-stash").textContent = `仓库 ${game.stash.length}/${STASH_LIMIT}`;
    ui("workshop-bag").setAttribute("aria-pressed", String(storing));
    ui("workshop-stash").setAttribute("aria-pressed", String(!storing));
    ui("workshop-status").textContent = message;
    ui("workshop-status").hidden = !message;
    const items = list.map(item => {
      const el = action(item.name + (item.calibration ? ` · ${item.calibration}` : ""), () => {
        selected = item.id;
        confirmRecycle = false;
        message = "";
        render();
        ui("workshop-detail").scrollIntoView({ block: "nearest" });
      });
      el.dataset.quality = item.quality;
      el.setAttribute("aria-pressed", String(selected === item.id));
      return el;
    });
    ui("workshop-items").replaceChildren(...(items.length ? items : [node("p", storing ? "背包里暂时没有可整理的装备。" : "仓库为空。", "panel-hint")]));
    const item = list.find(entry => entry.id === selected);
    if (!item) {
      ui("workshop-detail").replaceChildren(node("p", "选择装备后可以整理仓库、回收配件或调校。", "panel-hint"));
      return;
    }
    const title = node("h3", item.name);
    title.style.color = QUALITY[item.quality].color;
    const meta = node("p", `${QUALITY[item.quality].name} · ${SLOT_NAMES[item.slot]}${item.calibration ? " · 已调校 " + item.calibration : ""}`, "panel-hint");
    const mods = node("div", "", "item-mods");
    for (const [key, value] of Object.entries(item.mods)) {
      if (value) mods.append(node("span", `${MOD_LABELS[key][0]} +${value}${MOD_LABELS[key][1]}`));
    }
    const buttons = node("div", "", "detail-actions");
    const full = storing ? game.stash.length >= STASH_LIMIT : game.bag.length >= BAG_LIMIT;
    const transfer = action(storing ? "存入仓库" : "取回背包", () => {
      if (moveSupply(game, storing ? "store" : "retrieve", item.id)) {
        selected = undefined;
        confirmRecycle = false;
        message = storing ? "已存入仓库" : "已取回背包";
        render();
      }
    }, full);
    buttons.append(transfer);
    if (full) buttons.append(node("span", storing ? "仓库已满" : "背包已满", "panel-hint"));
    if (storing) {
      const reward = SCRAP[item.quality];
      const scrap = action(confirmRecycle ? `确认拆解 · +${reward} 配件` : `拆解 · +${reward} 配件`, () => {
        if (confirmRecycle) {
          const parts = recoverParts(game, item.id);
          message = parts ? `获得 ${parts} 个配件` : "";
          selected = undefined;
        }
        confirmRecycle = !confirmRecycle;
        render();
      });
      buttons.append(scrap);
    }
    const children = [title, meta, mods, buttons];
    if (storing && !item.calibration) {
      const plans = node("div", "", "detail-actions");
      for (const plan of CALIBRATIONS[item.slot]) {
        plans.append(action(`${plan.name} · ${plan.label}`, () => {
          if (calibrate(game, item.id, plan.id)) {
            message = `已完成${plan.name}调校`;
            render();
          }
        }, game.parts < CALIBRATION_COST));
      }
      children.push(node("h3", `调校 · ${CALIBRATION_COST} 配件`), plans);
    }
    ui("workshop-detail").replaceChildren(...children);
  }

  ui("workshop-bag").addEventListener("click", () => switchTab("bag"));
  ui("workshop-stash").addEventListener("click", () => switchTab("stash"));
  return {
    show(current) {
      game = current;
      root.hidden = false;
      switchTab("bag");
    },
  };
}
