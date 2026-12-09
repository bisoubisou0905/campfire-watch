import { AREAS, BAG_LIMIT, ENEMIES, FIRE, ROLES } from "./content.mjs?v=5";
import {
  ATTRIBUTE_GAIN, ATTRIBUTES, EMPTY_ATTRIBUTES, EMPTY_RANKS, TALENT_CAPS, actionStats, lootRoll, makeGear,
  mitigation, stats, talentTree,
} from "./growth.mjs?v=5";
import { DIFFICULTIES, canStand, clearLine, generatePassage, newSeed, pathPoint } from "./world.mjs?v=5";
import { KILL_PARTS } from "./workshop.mjs?v=5";

export const STEP = 1 / 60;
const DODGE = { duration: 0.18, speed: 685, interval: 2.0 };
const POTION_LIMIT = 5;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const vector = (a, b) => {
  const length = distance(a, b);
  return length ? { x: (b.x - a.x) / length, y: (b.y - a.y) / length } : { x: 0, y: 0 };
};
const toward = (point, direction, length) => ({ x: point.x + direction.x * length, y: point.y + direction.y * length });

export function neededXp(level) { return 44 + (level - 1) * 28; }

function newVisits() {
  return Object.fromEntries([...Object.keys(AREAS), "tunnels"].map(key => [key, { defeated: [], opened: [], loot: [] }]));
}

function areaDefinition(game, areaId) {
  return areaId === "tunnels" ? game.passage : AREAS[areaId];
}

function upgradeItem(item) {
  const { id, slot, quality, name, power, hp, armor } = item;
  return {
    id, slot, quality, name, itemLevel: 1, affixes: [],
    mods: { impact: power * 3, signal: power * 3, hp, armor },
  };
}

function restore(game, saved) {
  for (const key of ["level", "xp", "points", "bag", "equipment", "potions", "complete", "nextId"]) {
    game[key] = saved[key];
  }
  game.visits = { ...newVisits(), ...saved.visits };
  if (saved.version === 4) {
    for (const key of ["difficulty", "deepUnlocked", "passageComplete", "passageSeed", "waypoints", "stash", "parts"]) {
      game[key] = saved[key];
    }
  } else {
    if (saved.complete) game.waypoints.push("station");
    for (const [areaId, area] of Object.entries(AREAS)) {
      for (const id of game.visits[areaId].defeated) {
        game.parts += KILL_PARTS[area.enemies[id]?.[0]] ?? 0;
      }
    }
  }
  if (saved.version >= 3) {
    game.ranks = { ...EMPTY_RANKS, ...saved.ranks };
    if (saved.boundSkill === "auxiliary" && game.ranks.auxiliary) game.boundSkill = "auxiliary";
    for (const key of ["attributes", "attributePoints", "misses"]) game[key] = saved[key];
    return;
  }
  game.attributePoints = ATTRIBUTE_GAIN * (game.level - 1);
  for (const key of ["attack", "skill"]) {
    game.ranks[key] = Math.min(saved.ranks[key], TALENT_CAPS[key]);
    game.points += saved.ranks[key] - game.ranks[key];
  }
  game.bag = game.bag.map(upgradeItem);
  game.equipment = Object.fromEntries(Object.entries(game.equipment).map(([key, item]) => [key, upgradeItem(item)]));
  game.visits = Object.fromEntries(Object.entries(game.visits).map(([key, visit]) => [key, {
    ...visit, loot: visit.loot.map(pickup => pickup.item ? { ...pickup, item: upgradeItem(pickup.item) } : pickup),
  }]));
}

export function createGame(roleId, saved) {
  const role = ROLES[roleId];
  const game = {
    roleId, role, time: 0, phase: "play", revision: 0, notice: null, nextId: 1,
    visits: newVisits(), level: 1, xp: 0, points: 0, ranks: { ...EMPTY_RANKS },
    attributes: { ...EMPTY_ATTRIBUTES }, attributePoints: 0, misses: 0, boundSkill: "skill",
    bag: [], equipment: {}, stash: [], parts: 0, potions: 3, complete: false,
    difficulty: "survey", deepUnlocked: false, passageComplete: false, passageSeed: newSeed(), waypoints: ["camp"],
    player: { radius: 14, facing: { x: 0, y: -1 }, move: 0 },
  };
  if ([2, 3, 4].includes(saved?.version) && saved.roleId === roleId) restore(game, saved);
  game.passage = generatePassage(game.passageSeed);
  enter(game, "camp");
  rest(game);
  return game;
}

export function snapshot(game) {
  const saved = { version: 4 };
  for (const key of ["roleId", "visits", "level", "xp", "points", "ranks", "bag", "equipment", "potions", "complete", "nextId",
    "attributes", "attributePoints", "misses", "boundSkill", "difficulty", "deepUnlocked", "passageComplete", "passageSeed",
    "waypoints", "stash", "parts"]) {
    saved[key] = game[key];
  }
  return saved;
}

function notify(game, text) { game.notice = { text, until: game.time + 2.8 }; }

function makeEnemy(tuple, index, difficulty) {
  const [type, x, y] = tuple;
  const base = ENEMIES[type];
  const spec = {
    ...base, hp: Math.round(base.hp * difficulty.hp), damage: Math.round(base.damage * difficulty.damage),
    xp: Math.round(base.xp * difficulty.xp),
  };
  return {
    id: index, type, spec, x, y, home: { x, y }, hp: spec.hp, radius: spec.radius,
    active: false, cooldown: 0.25, strike: null, flash: 0, time: 0, facing: { x: 0, y: 1 }, frenzied: false, slow: 0,
  };
}

function enter(game, key, arrival = "south") {
  game.areaId = key;
  game.area = areaDefinition(game, key);
  game.visit = game.visits[key];
  game.enemies = game.area.enemies
    .map((entry, index) => makeEnemy(entry, index, DIFFICULTIES[game.difficulty]))
    .filter(enemy => !game.visit.defeated.includes(enemy.id));
  game.pickups = game.visit.loot;
  game.obstacles = game.area.props.filter(prop => prop.kind !== "lamp");
  if (key === "camp") game.obstacles.push(FIRE);
  game.bolts = [];
  game.effects = [];
  game.drone = null;
  game.lastHurt = -10;
  Object.assign(game.player, game.area.spawns[arrival], {
    cast: null, evade: 0, charge: false, grace: 0.45, move: 0, attack: 0, skill: 0, dodge: 0,
  });
  game.revision += 1;
}

function rest(game) {
  const total = stats(game);
  game.player.hp = total.hp;
  game.player.energy = total.energy;
  game.potions = Math.max(game.potions, 3);
  game.revision += 1;
}

export function returnToCamp(game) {
  if (game.phase === "play" && game.time - game.lastHurt < 3) {
    notify(game, "脱离战斗 3 秒后才能回营");
    return false;
  }
  game.phase = "play";
  enter(game, "camp");
  rest(game);
  notify(game, "已在营地补满生命和基础药剂");
  return true;
}

export function replay(game, difficulty = game.difficulty) {
  if ((!game.complete && !game.deepUnlocked) || game.areaId !== "camp") return false;
  if (!Object.hasOwn(DIFFICULTIES, difficulty) || (difficulty === "deep" && !game.deepUnlocked)) return false;
  game.visits = newVisits();
  game.complete = false;
  game.passageComplete = false;
  game.difficulty = difficulty;
  game.passageSeed = newSeed();
  game.passage = generatePassage(game.passageSeed);
  game.misses = 0;
  return returnToCamp(game);
}

export function equip(game, id) {
  const index = game.bag.findIndex(item => item.id === id);
  if (index === -1) return false;
  const [item] = game.bag.splice(index, 1);
  const previous = game.equipment[item.slot];
  if (previous) game.bag.splice(index, 0, previous);
  game.equipment[item.slot] = item;
  equipmentChanged(game);
  return true;
}

function equipmentChanged(game) {
  const total = stats(game);
  game.player.hp = Math.min(game.player.hp, total.hp);
  game.player.energy = Math.min(game.player.energy, total.energy);
  game.revision += 1;
}

export function unequip(game, slot) {
  const item = game.equipment[slot];
  if (!item || game.bag.length >= BAG_LIMIT) return false;
  game.bag.push(item);
  delete game.equipment[slot];
  equipmentChanged(game);
  return true;
}

export function drop(game, id) {
  const index = game.bag.findIndex(item => item.id === id);
  if (index === -1) return;
  const [item] = game.bag.splice(index, 1);
  game.pickups.push({ x: game.player.x, y: game.player.y, item });
  game.revision += 1;
}

export function talentRule(game, key, tree = talentTree(game.roleId)) {
  const talent = Object.hasOwn(tree, key) ? tree[key] : null;
  if (!talent) return "未找到天赋";
  if (game.ranks[key] >= talent.max) return "已满级";
  const required = talent.level + game.ranks[key];
  if (game.level < required) return `需要角色 Lv.${required}`;
  const missing = talent.needs?.filter(parent => !game.ranks[parent]);
  if (missing?.length) return "前置 " + missing.map(parent => tree[parent].name).join("、");
  return game.points ? "" : "需要天赋点";
}

export function train(game, key) {
  if (talentRule(game, key)) return false;
  game.points -= 1;
  game.ranks[key] += 1;
  game.revision += 1;
  return true;
}

export function bindSkill(game, key) {
  if (key !== "skill" && !(key === "auxiliary" && game.ranks.auxiliary)) return false;
  game.boundSkill = key;
  game.revision += 1;
  return true;
}

export function allocate(game, key) {
  if (!game.attributePoints || !Object.hasOwn(ATTRIBUTES, key)) return false;
  game.attributePoints -= 1;
  game.attributes[key] += 1;
  game.revision += 1;
  return true;
}

export function respec(game) {
  if (game.areaId !== "camp") return false;
  game.points += Object.values(game.ranks).reduce((sum, rank) => sum + rank, 0);
  game.attributePoints += Object.values(game.attributes).reduce((sum, value) => sum + value, 0);
  game.ranks = { ...EMPTY_RANKS };
  game.attributes = { ...EMPTY_ATTRIBUTES };
  game.boundSkill = "skill";
  rest(game);
  return true;
}

export function drink(game) {
  if (game.phase !== "play" || !game.potions) return;
  const maximum = stats(game).hp;
  if (game.player.hp >= maximum) return;
  game.potions -= 1;
  game.player.hp = Math.min(maximum, game.player.hp + 49);
  effect(game, "ring", game.player, "#b5f1a3", 35, 0.40);
  game.revision += 1;
}

function loot(game, where, item) {
  game.pickups.push({ x: where.x, y: where.y, item });
}

function downInArea(game, zone, type) {
  const index = areaDefinition(game, zone).enemies.findIndex(([id]) => id === type);
  return game.visits[zone].defeated.includes(index);
}

export function objective(game) {
  if (game.areaId === "tunnels") {
    if (game.passageComplete) return { text: "中继器已启动，可回营整理装备。", point: null };
    return downInArea(game, "tunnels", "core")
      ? { text: "启动中继器", point: game.area.landmarks.find(point => point.kind === "passageTerminal") }
      : { text: "沿走廊寻找谐振核", point: game.area.landmarks.find(point => point.kind === "passageTerminal") };
  }
  if (game.complete && game.areaId === "station" && !game.passageComplete) {
    return { text: "前往升降梯，调查地下中继廊道", point: game.area.landmarks.find(point => point.id === "lift") };
  }
  if (game.complete) return { text: "讯号已恢复。可回营再次调查。", point: null };
  if (game.areaId === "camp") return { text: "沿东侧出口进入雾松步道", point: game.area.landmarks[0] };
  if (game.areaId === "trail") return { text: "沿步道东北方向寻找旧观测站", point: game.area.landmarks.find(point => point.id === "station") };
  return downInArea(game, "station", "boss")
    ? { text: "前往北侧终端恢复讯号", point: game.area.landmarks[1] }
    : { text: "清理观测站，击败失频体", point: game.enemies.find(enemy => enemy.type === "boss") };
}

export function focus(game) {
  const nearby = game.pickups.filter(item => distance(game.player, item) <= 68 && clearLine(game.area, game.player, item));
  const eligible = nearby.filter(item => item.item ? game.bag.length < BAG_LIMIT : game.potions < POTION_LIMIT);
  if (eligible.length) {
    const pickup = eligible.reduce((nearest, item) => distance(game.player, item) < distance(game.player, nearest) ? item : nearest);
    return { kind: "pickup", name: "拾取" + (pickup.item?.name ?? "急救剂"), point: pickup };
  }
  const point = game.area.landmarks
    .filter(item => distance(game.player, item) < 81 && !game.visit.opened.includes(item.id)
      && (!item.needsRepair || game.complete) && clearLine(game.area, game.player, item))
    .sort((a, b) => distance(game.player, a) - distance(game.player, b))[0];
  if (point) return { kind: point.kind, name: point.name, point };
  if (nearby.length) return { kind: "pickup", name: nearby[0].item ? "背包已满" : "药剂已满", point: nearby[0] };
  return null;
}

export function interact(game) {
  const target = focus(game);
  if (!target || game.phase !== "play") return;
  const { point, kind } = target;
  if (kind === "exit") {
    enter(game, point.next, point.arrival);
    if (point.next === "camp") rest(game);
    notify(game, game.area.name);
  } else if (kind === "rest") {
    rest(game);
    notify(game, "已补满生命和基础药剂");
  } else if (kind === "cache") {
    game.visit.opened.push(point.id);
    const starter = point.id === "field-kit";
    const itemLevel = starter ? 1 : game.areaId === "tunnels" ? 4 : 2;
    loot(game, point, makeGear(game, point.loot, "tuned", itemLevel, starter ? "starter" : undefined));
    game.revision += 1;
  } else if (kind === "terminal") {
    if (!downInArea(game, "station", "boss")) return notify(game, "干扰仍在，先击败失频体");
    game.complete = true;
    if (!game.waypoints.includes("station")) game.waypoints.push("station");
    game.visit.opened.push(point.id);
    game.revision += 1;
    notify(game, "任务完成，观测讯号已恢复");
  } else if (kind === "passageTerminal") {
    if (!downInArea(game, "tunnels", "core")) return notify(game, "干扰仍在，先击败谐振核");
    game.passageComplete = true;
    game.deepUnlocked = true;
    game.visit.opened.push(point.id);
    game.revision += 1;
    notify(game, "地下中继器已恢复，营地已开放深雾");
  } else if (kind === "workshop") {
    return "workshop";
  } else if (kind === "relay") {
    if (!game.waypoints.includes(game.areaId)) {
      game.waypoints.push(game.areaId);
      game.revision += 1;
      notify(game, game.area.name + "中继点已激活");
    }
    return "relay";
  } else if (point.item ? game.bag.length >= BAG_LIMIT : game.potions >= POTION_LIMIT) {
    notify(game, point.item ? "背包装满了" : "药剂已满");
  } else {
    if (point.item) {
      game.bag.push(point.item);
      notify(game, "已拾取 " + point.item.name);
    } else {
      game.potions += 1;
      notify(game, "已拾取急救剂");
    }
    game.pickups.splice(game.pickups.indexOf(point), 1);
    game.revision += 1;
  }
}

export function relayDestinations(game) {
  return game.waypoints.filter(key => key !== game.areaId && (key !== "tunnels" || game.complete))
    .map(key => ({ key, name: areaDefinition(game, key).name }));
}

export function relayTravel(game, destination) {
  const relay = game.area.landmarks.find(point => point.kind === "relay");
  if (!relay || game.phase !== "play" || !game.waypoints.includes(game.areaId) || distance(game.player, relay) >= 81) return false;
  if (!relayDestinations(game).some(point => point.key === destination)) return false;
  if (game.time - game.lastHurt < 3) {
    notify(game, "脱离战斗 3 秒后才能使用中继点");
    return false;
  }
  enter(game, destination, "relay");
  if (destination === "camp") rest(game);
  notify(game, "已抵达" + game.area.name);
  return true;
}

function move(game, entity, direction, step) {
  const next = toward(entity, direction, step);
  if (game.area.rooms) {
    const margin = entity.radius + 1;
    if (canStand(game.area, next, margin)) Object.assign(entity, next);
    else if (canStand(game.area, { x: next.x, y: entity.y }, margin)) entity.x = next.x;
    else if (canStand(game.area, { x: entity.x, y: next.y }, margin)) entity.y = next.y;
    return;
  }
  entity.x = clamp(next.x, 32, game.area.width - 32);
  entity.y = clamp(next.y, 36, game.area.height - 36);
  for (const obstacle of game.obstacles) {
    const gap = obstacle.radius + entity.radius + 2;
    const length = distance(obstacle, entity);
    if (length > 0 && length < gap) Object.assign(entity, toward(obstacle, vector(obstacle, entity), gap));
  }
  if (game.areaId === "station") {
    entity.y = clamp(entity.y, 123, 729);
    entity.x = entity.y > 647 ? clamp(entity.x, 480, 669) : clamp(entity.x, 189, 961);
  }
}

function nearest(game, origin, range, excluded) {
  let result = null;
  for (const enemy of game.enemies) {
    const gap = distance(origin, enemy) - enemy.radius;
    if (enemy.hp > 0 && gap <= range && !excluded?.has(enemy.id) && clearLine(game.area, origin, enemy)) {
      result = enemy;
      range = gap;
    }
  }
  return result;
}

export function combatFocus(game) {
  const locked = game.player.cast?.target;
  if (locked?.hp > 0) return locked;
  const target = nearest(game, game.player, Math.max(game.role.attack.range, game.role.skill.range));
  return target?.active ? target : null;
}

function effect(game, kind, origin, color, radius, life, extra = {}) {
  game.effects.push({ kind, x: origin.x, y: origin.y, color, radius, life, remaining: life, ...extra });
}

function hit(game, enemy, damage) {
  enemy.hp = Math.max(0, enemy.hp - damage);
  enemy.active = true;
  enemy.flash = 0.10;
  effect(game, "number", enemy, "#fff3cb", 0, 0.48, { damage });
  if (enemy.hp > 0) return;
  game.visit.defeated.push(enemy.id);
  game.xp += enemy.spec.xp;
  game.parts += KILL_PARTS[enemy.type];
  while (game.xp >= neededXp(game.level)) {
    game.xp -= neededXp(game.level);
    game.level += 1;
    game.points += 1;
    game.attributePoints += ATTRIBUTE_GAIN;
    game.player.hp = Math.min(stats(game).hp, game.player.hp + 26);
    notify(game, "升到 " + game.level + " 级，可分配属性和天赋");
  }
  const result = lootRoll(game, enemy.type);
  if (result?.gear) loot(game, enemy, result.gear);
  else if (result?.potion) game.pickups.push({ x: enemy.x, y: enemy.y });
  effect(game, "ring", enemy, "#b9d4c6", enemy.radius + 16, 0.30);
  game.revision += 1;
}

function refill(game, amount) {
  if (!amount) return;
  game.player.energy = Math.min(stats(game).energy, game.player.energy + amount);
}

function bolt(game, origin, direction, action, radius) {
  game.bolts.push({
    x: origin.x, y: origin.y, direction, travel: action.range + radius, damage: action.damage,
    color: game.role.color, radius, speed: 675, refill: action.refill, pierce: action.pierce,
    link: action.link, seen: new Set(),
  });
}

function areaHit(game, center, action) {
  effect(game, "ring", center, game.role.color, action.radius, 0.46);
  let landed = false;
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0 || distance(center, enemy) > action.radius + enemy.radius || !clearLine(game.area, center, enemy)) continue;
    hit(game, enemy, action.damage);
    if (action.slow) enemy.slow = Math.max(enemy.slow, action.slow);
    if (action.interrupt && !enemy.spec.boss) enemy.strike = null;
    landed = true;
  }
  if (landed) refill(game, action.refill);
}

function resolveCast(game, cast) {
  const player = game.player;
  const action = cast.action;
  const target = cast.target?.hp > 0 ? cast.target : nearest(game, player, action.range);
  const aim = target && distance(player, target) > 1 ? vector(player, target) : player.facing;
  player.facing = aim;
  switch (action.kind) {
    case "bolt":
      bolt(game, player, aim, action, game.roleId === "taoist" ? 6 : 4);
      break;
    case "sweep": {
      const threshold = action.wide ? 0 : 0.30;
      effect(game, "sweep", player, game.role.color, action.range, 0.21, {
        angle: Math.atan2(aim.y, aim.x), spread: Math.acos(threshold),
      });
      let landed = false;
      for (const enemy of game.enemies) {
        if (enemy.hp <= 0 || distance(player, enemy) > action.range + enemy.radius || !clearLine(game.area, player, enemy)) continue;
        const dir = vector(player, enemy);
        if (dir.x * aim.x + dir.y * aim.y >= threshold) {
          hit(game, enemy, action.damage);
          landed = true;
        }
      }
      if (landed) refill(game, action.refill);
      break;
    }
    case "drone":
      game.drone = { ...toward(player, { x: -0.7, y: -0.7 }, 35), life: action.duration, cooldown: 0, action };
      effect(game, "ring", player, game.role.color, 53, 0.35);
      break;
    case "charge": {
      const length = target ? clamp(distance(player, target) + 24, 68, action.range) : action.range;
      player.evade = length / DODGE.speed;
      player.grace = 0.37;
      player.burst = aim;
      player.charge = action;
      break;
    }
    case "storm": {
      const point = toward(player, aim, target ? Math.min(action.range, distance(player, target)) : 115);
      areaHit(game, clearLine(game.area, player, point) ? point : player, action);
      break;
    }
    case "pulse":
      if (action.grace) player.grace = Math.max(player.grace, action.grace);
      areaHit(game, player, action);
      break;
  }
}

function updatePlayer(game, dt, input) {
  const player = game.player;
  const moving = Math.hypot(input.x, input.y);
  const direction = moving ? { x: input.x / moving, y: input.y / moving } : player.facing;
  if (moving > 0.03 && !player.cast && player.evade <= 0) player.facing = direction;
  for (const timer of ["attack", "skill", "dodge", "grace"]) player[timer] = Math.max(0, player[timer] - dt);
  if (input.dodge && player.dodge <= 0 && player.evade <= 0) {
    player.dodge = DODGE.interval / (1 + 0.025 * game.attributes.agility);
    player.evade = DODGE.duration;
    player.grace = Math.max(player.grace, 0.31);
    player.burst = direction;
    player.cast = null;
    effect(game, "ring", player, "#b8ddd3", 27, 0.24);
  }
  player.move = moving;
  if (player.evade > 0) {
    move(game, player, player.burst, DODGE.speed * Math.min(dt, player.evade));
    player.evade -= dt;
    if (player.evade <= 0 && player.charge) {
      areaHit(game, player, player.charge);
      player.charge = false;
    }
    return;
  }
  if (moving > 0) move(game, player, direction, game.role.speed * Math.min(1, moving) * dt * (player.cast ? 0.57 : 1));
  if (player.cast) {
    player.cast.time -= dt;
    if (player.cast.time <= 0) {
      resolveCast(game, player.cast);
      player.cast = null;
    }
  }
  if (player.cast || player.evade > 0) return;
  let key, action;
  if (input.skill && player.skill <= 0) {
    const candidate = actionStats(game, "skill");
    if (player.energy >= candidate.cost) {
      action = candidate;
      key = "skill";
      player.energy -= candidate.cost;
    }
  }
  if (!action && input.attack && player.attack <= 0) {
    key = "attack";
    action = actionStats(game, key);
  }
  if (!action) return;
  player.cast = { action, time: action.windup, target: nearest(game, player, action.range) };
  player[key] = action.interval;
}

function hurt(game, rawDamage) {
  if (game.player.grace > 0) return;
  const damage = Math.max(1, Math.round(rawDamage * mitigation(stats(game).armor)));
  game.player.hp = Math.max(0, game.player.hp - damage);
  game.player.grace = 0.32;
  game.lastHurt = game.time;
  effect(game, "number", game.player, "#ffa69a", 0, 0.54, { damage });
}

function enemyStrike(game, enemy, dt) {
  enemy.strike.left -= dt;
  if (enemy.strike.left > 0) return;
  const strike = enemy.strike;
  if (distance(game.player, strike.point) <= strike.radius + game.player.radius
      && clearLine(game.area, strike.point, game.player)) hurt(game, enemy.spec.damage);
  effect(game, "ring", strike.point, "#fc9582", strike.radius, 0.27);
  enemy.strike = null;
}

function updateEnemy(game, enemy, dt) {
  if (enemy.hp <= 0) return;
  const { spec } = enemy;
  const player = game.player;
  const gap = distance(enemy, player);
  enemy.time += dt;
  enemy.flash = Math.max(0, enemy.flash - dt);
  enemy.cooldown = Math.max(0, enemy.cooldown - dt);
  enemy.slow = Math.max(0, enemy.slow - dt);
  if (enemy.strike) return enemyStrike(game, enemy, dt);
  const visible = (gap <= spec.aggro || enemy.active) && clearLine(game.area, enemy, player);
  if (gap <= spec.aggro && visible) enemy.active = true;
  else if (distance(enemy, enemy.home) > spec.aggro + 120 && gap > spec.aggro + 150) enemy.active = false;
  if (!enemy.active) {
    if (distance(enemy, enemy.home) > 4) {
      const next = pathPoint(game.area, enemy, enemy.home, enemy.radius + 2);
      move(game, enemy, vector(enemy, next), spec.speed * dt);
    }
    return;
  }
  const frenzied = spec.boss && enemy.hp <= spec.hp / 2;
  if (frenzied && !enemy.frenzied) {
    enemy.frenzied = true;
    notify(game, spec.name + "过载，留神扩大的红圈");
    effect(game, "ring", enemy, "#f9a1ea", 138, 0.75);
  }
  enemy.facing = vector(enemy, player);
  const reach = spec.ranged ?? enemy.radius + player.radius + (frenzied ? 32 : 18);
  if (gap <= reach && visible) {
    if (enemy.cooldown <= 0) {
      const windup = frenzied ? 0.68 : spec.windup;
      enemy.strike = {
        left: windup, windup, radius: frenzied ? 82 : spec.reach,
        point: { x: player.x, y: player.y },
      };
      enemy.cooldown = spec.interval * (frenzied ? 0.79 : 1);
    }
    return;
  }
  const next = pathPoint(game.area, enemy, player, enemy.radius + 2);
  const direction = vector(enemy, next);
  if (game.area.rooms) {
    move(game, enemy, direction, spec.speed * dt * (frenzied ? 1.15 : 1) * (enemy.slow ? 0.65 : 1));
    return;
  }
  for (const other of game.enemies) {
    if (other === enemy || other.hp <= 0 || distance(other, enemy) > other.radius + enemy.radius + 7) continue;
    const away = vector(other, enemy);
    direction.x += away.x * 0.38;
    direction.y += away.y * 0.38;
  }
  move(game, enemy, direction, spec.speed * dt * (frenzied ? 1.15 : 1) * (enemy.slow ? 0.65 : 1));
}

function updateShots(game, dt) {
  for (const shot of game.bolts) {
    Object.assign(shot, toward(shot, shot.direction, shot.speed * dt));
    if (!canStand(game.area, shot)) {
      shot.travel = 0;
      continue;
    }
    shot.travel -= shot.speed * dt;
    const target = nearest(game, shot, shot.radius, shot.seen);
    if (target) {
      hit(game, target, shot.damage);
      shot.seen.add(target.id);
      refill(game, shot.refill);
      shot.refill = 0;
      if (shot.link) {
        const next = nearest(game, target, shot.link, shot.seen);
        if (next) {
          hit(game, next, Math.round(shot.damage * 0.55));
          effect(game, "link", target, shot.color, 0, 0.18, { endX: next.x, endY: next.y });
        }
      }
      if (shot.pierce) {
        shot.pierce -= 1;
        shot.damage = Math.round(shot.damage * 0.58);
      } else {
        shot.travel = 0;
      }
    }
  }
  game.bolts = game.bolts.filter(shot => shot.travel > 0);
  if (!game.drone) return;
  const drone = game.drone;
  drone.life -= dt;
  if (drone.life <= 0) {
    game.drone = null;
    return;
  }
  const offset = toward(game.player, { x: -0.73, y: -0.73 }, 37);
  const follow = canStand(game.area, offset) ? offset : game.player;
  const pace = Math.min(1, dt * 7);
  const x = drone.x + (follow.x - drone.x) * pace;
  const y = drone.y + (follow.y - drone.y) * pace;
  Object.assign(drone, canStand(game.area, { x, y }) ? { x, y } : { x: follow.x, y: follow.y });
  drone.cooldown -= dt;
  const action = drone.action;
  const target = nearest(game, drone, action.range);
  if (target && drone.cooldown <= 0) {
    bolt(game, drone, vector(drone, target), action, 5);
    drone.cooldown = action.cadence;
  }
}

export function tick(game, dt, input) {
  if (game.phase !== "play") return;
  game.time += dt;
  const total = stats(game);
  game.player.energy = Math.min(total.energy, game.player.energy + total.regen * dt);
  game.effects = game.effects.filter(fx => (fx.remaining -= dt) > 0);
  updatePlayer(game, dt, input);
  updateShots(game, dt);
  for (const enemy of game.enemies) updateEnemy(game, enemy, dt);
  game.enemies = game.enemies.filter(enemy => enemy.hp > 0);
  if (game.player.hp <= 0) game.phase = "down";
}
