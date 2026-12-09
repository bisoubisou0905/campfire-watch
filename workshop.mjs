import { BAG_LIMIT } from "./content.mjs?v=5";

export const STASH_LIMIT = 24;
export const CALIBRATION_COST = 9;
export const SCRAP = { standard: 1, tuned: 3, rare: 6 };
export const KILL_PARTS = { stray: 1, brute: 2, flare: 2, elite: 5, boss: 9, core: 14 };
export const CALIBRATIONS = {
  weapon: [
    { id: "weight", name: "配重", label: "普攻伤害 +10%", mods: { impact: 10 } },
    { id: "tuning", name: "调频", label: "技能伤害 +12%", mods: { signal: 12 } },
  ],
  shell: [
    { id: "armor", name: "加衬", label: "护甲 +3", mods: { armor: 3 } },
    { id: "cushion", name: "缓冲", label: "生命 +12", mods: { hp: 12 } },
  ],
  charm: [
    { id: "battery", name: "扩容", label: "能量上限 +8", mods: { energy: 8 } },
    { id: "return", name: "回流", label: "每秒回能 +1", mods: { regen: 1 } },
  ],
};

export function atCamp(game) {
  return game.phase === "play" && game.areaId === "camp";
}

export function moveSupply(game, direction, id) {
  if (!atCamp(game) || (direction !== "store" && direction !== "retrieve")) return false;
  const storing = direction === "store";
  const from = storing ? game.bag : game.stash;
  const to = storing ? game.stash : game.bag;
  const index = from.findIndex(item => item.id === id);
  if (index < 0 || to.length >= (storing ? STASH_LIMIT : BAG_LIMIT)) return false;
  const [item] = from.splice(index, 1);
  to.push(item);
  game.revision += 1;
  return true;
}

export function recoverParts(game, id) {
  if (!atCamp(game)) return 0;
  const index = game.bag.findIndex(item => item.id === id);
  if (index === -1) return 0;
  const reward = SCRAP[game.bag[index].quality];
  game.bag.splice(index, 1);
  game.parts += reward;
  game.revision += 1;
  return reward;
}

export function calibrate(game, id, choice) {
  if (!atCamp(game) || game.parts < CALIBRATION_COST) return false;
  const item = game.bag.find(candidate => candidate.id === id);
  if (!item || item.calibration) return false;
  const plan = CALIBRATIONS[item.slot].find(option => option.id === choice);
  if (!plan) return false;
  for (const [key, value] of Object.entries(plan.mods)) item.mods[key] = Number(((item.mods[key] ?? 0) + value).toFixed(1));
  item.calibration = plan.name;
  game.parts -= CALIBRATION_COST;
  game.revision += 1;
  return true;
}
