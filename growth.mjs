import { ROLES } from "./content.mjs?v=5";
import { DIFFICULTIES } from "./world.mjs?v=5";

export const ATTRIBUTE_GAIN = 3;
export const ATTRIBUTES = {
  strength: { name: "力量", description: "每点普攻伤害 +4%" },
  agility: { name: "敏捷", description: "每点攻速 +4%，同时缩短闪避冷却" },
  vitality: { name: "体魄", description: "每点生命上限 +7" },
  focus: { name: "专注", description: "每点技能伤害 +5%，能量上限 +5，回能 +0.45/秒" },
};
export const EMPTY_ATTRIBUTES = { strength: 0, agility: 0, vitality: 0, focus: 0 };
export const EMPTY_RANKS = {
  attack: 0, skill: 0, technique: 0, efficiency: 0, synergy: 0, rhythm: 0, reserve: 0, shelter: 0, survey: 0, auxiliary: 0,
};
export const TALENT_CAPS = { attack: 3, skill: 3 };
const styles = {
  taoist: { branches: ["符术", "雷法", "巡山"], attackMark: "符", skillMark: "雷",
    technique: ["贯雾符", "飞符可穿过一个敌人，对第二个目标造成 58% 伤害"],
    efficiency: ["扩雷阵", "雷阵半径扩大到 134，消耗减少 3 点能量"],
    auxiliary: "环身释放印记，击中敌人的移速降为 65%，持续 2.4 秒。" },
  athlete: { branches: ["近身", "冲阵", "体能"], attackMark: "扫", skillMark: "冲",
    technique: ["半圆横扫", "横扫扩大到正面 180°"],
    efficiency: ["回身冲锋", "冲锋落点范围 +15%，命中时返还 5 点能量"],
    auxiliary: "在当前位置释放震荡，打伤近身敌人并获得 0.85 秒免伤。" },
  technician: { branches: ["脉冲", "机组", "巡护"], attackMark: "脉", skillMark: "机",
    technique: ["跳频脉冲", "脉冲命中后可跳向一名附近敌人，造成 55% 伤害"],
    efficiency: ["备用电池", "无人机多工作 2 秒，开火间隔缩短到 0.47 秒"],
    auxiliary: "向周围释放干扰，命中时打断非首领敌人的攻击前摇。" },
};

export function talentBranches(roleId) {
  const [attack, skill, field] = styles[roleId].branches;
  return [
    { id: "attack", name: attack, nodes: ["attack", "technique", "rhythm"] },
    { id: "skill", name: skill, nodes: ["skill", "efficiency", "reserve", "auxiliary"] },
    { id: "field", name: field, nodes: ["shelter", "survey", "synergy"] },
  ];
}

export function talentTree(roleId) {
  const style = styles[roleId];
  return {
    attack: { name: "熟练动作", mark: style.attackMark, description: "每硬点普攻伤害 +10%", level: 2, max: TALENT_CAPS.attack },
    skill: { name: "职业专精", mark: style.skillMark, description: "每级技能伤害 +16%，冷却乘 0.94", level: 2, max: TALENT_CAPS.skill },
    technique: { name: style.technique[0], mark: "形", description: style.technique[1], level: 3, max: 1, needs: ["attack"] },
    rhythm: { name: "连击节奏", mark: "速", description: "每硬点攻速 +7%", level: 3, max: 2, needs: ["attack"] },
    efficiency: { name: style.efficiency[0], mark: "展", description: style.efficiency[1], level: 3, max: 1, needs: ["skill"] },
    auxiliary: { name: ROLES[roleId].auxiliary.name, mark: "式", description: style.auxiliary, level: 4, max: 1, needs: ["efficiency"] },
    reserve: { name: "节能调校", mark: "省", description: "每硬点使职业技能少消耗 3 点能量", level: 3, max: 2, needs: ["skill"] },
    shelter: { name: "野外准备", mark: "备", description: "每硬点增加 8 点生命上限和 1 点护甲", level: 2, max: 2 },
    survey: { name: "辨识踪迹", mark: "寻", description: "每硬点增加 8 点勘探，只提升已掉装备的品质", level: 3, max: 2, needs: ["shelter"] },
    synergy: { name: "协同训练", mark: "合", description: "熟练动作每个硬点额外提高 7% 技能伤害", level: 4, max: 1, needs: ["attack", "skill"] },
  };
}

export function stats(game, equipment = game.equipment) {
  const attr = game.attributes;
  const total = {
    hp: game.role.hp + (game.level - 1) * 8 + 7 * attr.vitality + 8 * game.ranks.shelter, armor: game.ranks.shelter,
    impact: 4 * attr.strength, tempo: 4 * attr.agility + 7 * game.ranks.rhythm, signal: 5 * attr.focus,
    energy: 36 + 5 * attr.focus, regen: 2.25 + 0.45 * attr.focus, skillLevel: 0, survey: 8 * game.ranks.survey,
  };
  for (const item of Object.values(equipment)) {
    for (const [key, value] of Object.entries(item.mods)) total[key] += value;
  }
  return total;
}

export function mitigation(armor) {
  return 100 / (100 + 5 * armor);
}

export function actionStats(game, key, total = stats(game)) {
  const source = key === "skill" && game.boundSkill === "auxiliary" ? "auxiliary" : key;
  const action = { ...game.role[source] };
  if (key === "attack") {
    action.damage = Math.round(action.damage * (1 + (total.impact + 10 * game.ranks.attack) / 100));
    action.interval /= 1 + total.tempo / 100;
    action.windup /= 1 + total.tempo / 100;
    action.refill = game.role.attack.interval * 8;
    if (game.ranks.technique) {
      action.pierce = game.roleId === "taoist" ? 1 : 0;
      action.link = game.roleId === "technician" ? 96 : 0;
      action.wide = game.roleId === "athlete";
    }
    return action;
  }
  const effectiveRank = game.ranks.skill + total.skillLevel;
  const synergy = game.ranks.synergy ? 7 * game.ranks.attack : 0;
  action.damage = Math.round(action.damage * (1 + (total.signal + 16 * effectiveRank + synergy) / 100));
  action.interval *= 0.94 ** effectiveRank;
  if (game.ranks.efficiency && action.kind === "storm") {
    action.radius = 134;
    action.cost -= 3;
  } else if (game.ranks.efficiency && action.kind === "charge") {
    action.radius *= 1.15;
    action.refill = 5;
  } else if (game.ranks.efficiency && action.kind === "drone") {
    action.duration += 2;
    action.cadence = 0.47;
  }
  action.cost -= 3 * game.ranks.reserve;
  return action;
}

export const MOD_LABELS = {
  impact: ["普攻伤害", "%"], tempo: ["攻速", "%"], signal: ["技能伤害", "%"],
  hp: ["生命", ""], armor: ["护甲", ""], energy: ["能量", ""], regen: ["每秒回能", ""],
  skillLevel: ["职业专精", " 级"], survey: ["勘探", ""],
};

const bases = {
  starter: { slot: "weapon", name: role => "改装" + role.weapon, mods: { impact: 19, signal: 12 } },
  impact: { slot: "weapon", name: role => "加重" + role.weapon, mods: { impact: 28 } },
  tempo: { slot: "weapon", name: role => "轻装" + role.weapon, mods: { impact: 8, tempo: 20 } },
  signal: { slot: "weapon", name: role => "调频" + role.weapon, mods: { signal: 33 } },
  guard: { slot: "shell", name: "护林外套", mods: { hp: 8, armor: 6 } },
  field: { slot: "shell", name: "急救夹克", mods: { hp: 18, armor: 2 } },
  coil: { slot: "charm", name: "便携线圈", mods: { signal: 18, energy: 5 } },
  survey: { slot: "charm", name: "寻雾罗盘", mods: { survey: 16, energy: 4 } },
  relay: { slot: "charm", name: "失频记录模块", mods: { skillLevel: 1, energy: 8 } },
  resonator: { slot: "charm", name: "重启谐振匣", mods: { signal: 23, skillLevel: 1, regen: 0.7 } },
};
const affixes = [
  { name: "加压", type: "prefix", key: "impact", min: 7, max: 12, slots: ["weapon", "charm"], level: 1, weight: 5 },
  { name: "谐振", type: "prefix", key: "signal", min: 8, max: 14, slots: ["weapon", "charm"], level: 1, weight: 5 },
  { name: "加衬", type: "prefix", key: "armor", min: 2, max: 3, slots: ["shell"], level: 1, weight: 5 },
  { name: "韧性", type: "prefix", key: "hp", min: 5, max: 9, slots: ["shell", "charm"], level: 1, weight: 4 },
  { name: "速动", type: "suffix", key: "tempo", min: 6, max: 11, slots: ["weapon"], level: 1, weight: 5 },
  { name: "余能", type: "suffix", key: "energy", min: 4, max: 8, slots: ["weapon", "charm"], level: 1, weight: 4 },
  { name: "搜迹", type: "suffix", key: "survey", min: 6, max: 10, slots: ["shell", "charm"], level: 1, weight: 4 },
  { name: "回流", type: "suffix", key: "regen", min: 0.6, max: 1, step: 0.2, slots: ["charm", "shell"], level: 3, weight: 3 },
  { name: "专修", type: "prefix", key: "skillLevel", min: 1, max: 1, slots: ["charm"], level: 3, weight: 2 },
];
const pools = {
  weapon: [["impact", 38], ["tempo", 35], ["signal", 27]],
  shell: [["guard", 50], ["field", 50]],
  charm: [["coil", 61], ["survey", 39]],
};
export const DROP_RULES = {
  trail: { gear: 34, potion: 20, level: 2, slots: [["weapon", 48], ["shell", 36], ["charm", 16]] },
  station: { gear: 44, potion: 17, level: 3, slots: [["weapon", 29], ["shell", 35], ["charm", 36]] },
  tunnels: { gear: 47, potion: 19, level: 4, slots: [["weapon", 30], ["shell", 33], ["charm", 37]] },
};
export const GUARANTEE = 4;

function weighted(entries, random) {
  let roll = random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of entries) {
    if (roll < weight) return value;
    roll -= weight;
  }
  return entries.at(-1)[0];
}

export function qualityOdds(itemLevel, survey) {
  const bonus = Math.min(12, survey * 0.35);
  const rare = (itemLevel >= 3 ? 9 : 4) + bonus * 0.4;
  const tuned = (itemLevel >= 3 ? 36 : 31) + bonus * 0.6;
  return { standard: 100 - tuned - rare, tuned, rare };
}

export function makeGear(game, slot, quality, itemLevel, baseId, random = Math.random) {
  const resolvedId = baseId ?? weighted(pools[slot], random);
  const base = bases[resolvedId];
  const name = typeof base.name === "function" ? base.name(ROLES[game.roleId]) : base.name;
  const applied = [];
  const mods = { ...base.mods };
  const types = quality === "rare" ? ["prefix", "suffix"] : quality === "tuned" ? [random() < 0.5 ? "prefix" : "suffix"] : [];
  for (const type of types) {
    const eligible = affixes.filter(rule => rule.type === type && rule.slots.includes(slot)
      && rule.level <= itemLevel && !(rule.key === "skillLevel" && mods.skillLevel));
    const rule = weighted(eligible.map(entry => [entry, entry.weight]), random);
    const step = rule.step ?? 1;
    const roll = Math.floor(random() * (Math.round((rule.max - rule.min) / step) + 1));
    const value = Number((rule.min + step * roll).toFixed(1));
    mods[rule.key] = Number(((mods[rule.key] ?? 0) + value).toFixed(1));
    applied.push({ name: rule.name, key: rule.key, value });
  }
  return { id: game.nextId++, slot, quality, name, itemLevel, baseId: resolvedId, mods, affixes: applied };
}

export function lootRoll(game, enemyType, random = Math.random) {
  const difficulty = DIFFICULTIES[game.difficulty];
  if (enemyType === "core") return { gear: makeGear(game, "charm", "rare", 5 + difficulty.itemLevelBonus, "resonator", random) };
  if (enemyType === "boss") return { gear: makeGear(game, "charm", "rare", 4 + difficulty.itemLevelBonus, "relay", random) };
  if (enemyType === "elite") return { gear: makeGear(game, "shell", "rare", 3 + difficulty.itemLevelBonus, "guard", random) };
  const rule = DROP_RULES[game.areaId];
  const gearChance = rule.gear + difficulty.gearBonus;
  const roll = random() * 100;
  if (game.misses >= GUARANTEE - 1 || roll < gearChance) {
    game.misses = 0;
    const slot = weighted(rule.slots, random);
    const itemLevel = rule.level + difficulty.itemLevelBonus;
    const quality = weighted(Object.entries(qualityOdds(itemLevel, stats(game).survey)), random);
    return { gear: makeGear(game, slot, quality, itemLevel, undefined, random) };
  }
  game.misses += 1;
  return roll < gearChance + rule.potion ? { potion: true } : null;
}
