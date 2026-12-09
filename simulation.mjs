import { AREAS, ENEMIES, FIRE, QUALITY, ROLES, SKILLS } from "./content.mjs?v=2";

export const STEP = 1 / 60;
const DODGE = { duration: 0.18, speed: 685, interval: 2.0 };
const POTION_LIMIT = 5;
const BAG_LIMIT = 14;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const vector = (a, b) => {
  const length = distance(a, b);
  return length ? { x: (b.x - a.x) / length, y: (b.y - a.y) / length } : { x: 0, y: 0 };
};
const toward = (point, direction, length) => ({ x: point.x + direction.x * length, y: point.y + direction.y * length });

export function neededXp(level) { return 44 + (level - 1) * 28; }

export function stats(game) {
  let hp = game.role.hp + (game.level - 1) * 8;
  let power = 0;
  let armor = 0;
  for (const item of Object.values(game.equipment)) {
    hp += item.hp;
    power += item.power;
    armor += item.armor;
  }
  return { hp, power, armor };
}

function newVisits() {
  return Object.fromEntries(Object.keys(AREAS).map(key => [key, { defeated: [], opened: [], loot: [] }]));
}

export function createGame(roleId, saved) {
  const role = ROLES[roleId];
  const game = {
    roleId, role, time: 0, phase: "play", revision: 0, notice: null, nextId: 1,
    visits: newVisits(), level: 1, xp: 0, points: 0, ranks: { attack: 0, skill: 0 },
    bag: [], equipment: {}, potions: 3, complete: false,
    player: { radius: 14, facing: { x: 0, y: -1 }, move: 0 },
  };
  if (saved?.version === 2 && saved.roleId === roleId) {
    for (const key of ["visits", "level", "xp", "points", "ranks", "bag", "equipment", "potions", "complete", "nextId"]) {
      game[key] = saved[key];
    }
  }
  enter(game, "camp");
  rest(game);
  return game;
}

export function snapshot(game) {
  const saved = { version: 2 };
  for (const key of ["roleId", "visits", "level", "xp", "points", "ranks", "bag", "equipment", "potions", "complete", "nextId"]) {
    saved[key] = game[key];
  }
  return saved;
}

function notify(game, text) { game.notice = { text, until: game.time + 2.8 }; }

function makeEnemy(tuple, index) {
  const [type, x, y] = tuple;
  const spec = ENEMIES[type];
  return {
    id: index, type, spec, x, y, home: { x, y }, hp: spec.hp, radius: spec.radius,
    active: false, cooldown: 0.25, strike: null, flash: 0, time: 0, facing: { x: 0, y: 1 }, frenzied: false,
  };
}

function enter(game, key, arrival = "south") {
  game.areaId = key;
  game.area = AREAS[key];
  game.visit = game.visits[key];
  game.enemies = game.area.enemies.map(makeEnemy).filter(enemy => !game.visit.defeated.includes(enemy.id));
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
  game.player.hp = stats(game).hp;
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

export function replay(game) {
  if (!game.complete || game.areaId !== "camp") return false;
  game.visits = newVisits();
  game.complete = false;
  return returnToCamp(game);
}

export function equip(game, id) {
  const index = game.bag.findIndex(item => item.id === id);
  if (index === -1) return false;
  const maxHp = stats(game).hp;
  const [item] = game.bag.splice(index, 1);
  const previous = game.equipment[item.slot];
  if (previous) game.bag.splice(index, 0, previous);
  game.equipment[item.slot] = item;
  const updatedHp = stats(game).hp;
  game.player.hp = clamp(game.player.hp + Math.max(0, updatedHp - maxHp), 0, updatedHp);
  game.revision += 1;
  return true;
}

export function drop(game, id) {
  const index = game.bag.findIndex(item => item.id === id);
  if (index === -1) return;
  const [item] = game.bag.splice(index, 1);
  game.pickups.push({ x: game.player.x, y: game.player.y, item });
  game.revision += 1;
}

export function train(game, key) {
  if (!game.points || !Object.hasOwn(SKILLS, key)) return false;
  game.points -= 1;
  game.ranks[key] += 1;
  game.revision += 1;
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

function gear(game, slot, quality) {
  const value = QUALITY[quality].value;
  const names = {
    weapon: ["备用" + game.role.weapon, "改装" + game.role.weapon, "破雾" + game.role.weapon],
    shell: ["备用风衣", "护林夹克", "绝缘风衣"],
    charm: ["应急灯牌", "高频校准器", "脉冲罗盘"],
  };
  return {
    id: game.nextId++, slot, quality, name: names[slot][value - 1],
    power: slot === "weapon" ? value * 4 + Math.floor(Math.random() * 3) : slot === "charm" ? value * 3 : 0,
    hp: slot === "shell" ? value * 9 : slot === "charm" ? value * 4 : 0,
    armor: slot === "shell" ? value * 4 : 0,
  };
}

function loot(game, where, slot, quality) {
  game.pickups.push({ x: where.x, y: where.y, item: gear(game, slot, quality) });
}

function isBossDown(game) {
  const bossIndex = AREAS.station.enemies.findIndex(([type]) => type === "boss");
  return game.visits.station.defeated.includes(bossIndex);
}

export function objective(game) {
  if (game.complete) return { text: "讯号已恢复。可回营再次调查。", point: null };
  if (game.areaId === "camp") return { text: "沿东侧出口进入雾松步道", point: game.area.landmarks[0] };
  if (game.areaId === "trail") return { text: "沿步道东北方向寻找旧观测站", point: game.area.landmarks.find(point => point.id === "station") };
  return isBossDown(game)
    ? { text: "前往北侧终端恢复讯号", point: game.area.landmarks[1] }
    : { text: "清理观测站，击败失频体", point: game.enemies.find(enemy => enemy.type === "boss") };
}

export function focus(game) {
  const nearby = game.pickups.filter(item => distance(game.player, item) <= 68);
  const eligible = nearby.filter(item => item.item ? game.bag.length < BAG_LIMIT : game.potions < POTION_LIMIT);
  if (eligible.length) {
    const pickup = eligible.reduce((nearest, item) => distance(game.player, item) < distance(game.player, nearest) ? item : nearest);
    return { kind: "pickup", name: "拾取" + (pickup.item?.name ?? "急救剂"), point: pickup };
  }
  const point = game.area.landmarks.find(item => distance(game.player, item) < 81 && !game.visit.opened.includes(item.id));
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
    loot(game, point, point.loot, "tuned");
    game.revision += 1;
  } else if (kind === "terminal") {
    if (!isBossDown(game)) return notify(game, "干扰仍在，先击败失频体");
    game.complete = true;
    game.visit.opened.push(point.id);
    game.revision += 1;
    notify(game, "任务完成，观测讯号已恢复");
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

function move(game, entity, direction, step) {
  const next = toward(entity, direction, step);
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

function nearest(game, origin, range) {
  let result = null;
  for (const enemy of game.enemies) {
    const gap = distance(origin, enemy) - enemy.radius;
    if (enemy.hp > 0 && gap <= range) {
      result = enemy;
      range = gap;
    }
  }
  return result;
}

function effect(game, kind, origin, color, radius, life, extra = {}) {
  game.effects.push({ kind, x: origin.x, y: origin.y, color, radius, life, remaining: life, ...extra });
}

function hit(game, enemy, baseDamage, key) {
  if (enemy.hp <= 0) return;
  const multiplier = 1 + (key === "skill" ? 0.20 : 0.12) * game.ranks[key];
  const damage = Math.round((baseDamage + stats(game).power) * multiplier);
  enemy.hp = Math.max(0, enemy.hp - damage);
  enemy.active = true;
  enemy.flash = 0.10;
  effect(game, "number", enemy, "#fff3cb", 0, 0.48, { damage });
  if (enemy.hp > 0) return;
  game.visit.defeated.push(enemy.id);
  game.xp += enemy.spec.xp;
  while (game.xp >= neededXp(game.level)) {
    game.xp -= neededXp(game.level);
    game.level += 1;
    game.points += 1;
    game.player.hp = Math.min(stats(game).hp, game.player.hp + 26);
    notify(game, "升到 " + game.level + " 级，背包内可分配技能点");
  }
  const roll = Math.random();
  if (enemy.type === "boss") loot(game, enemy, "charm", "rare");
  else if (enemy.type === "elite") loot(game, enemy, "shell", "rare");
  else if (roll < 0.32) {
    const slot = ["weapon", "shell", "charm"][Math.floor(Math.random() * 3)];
    loot(game, enemy, slot, Math.random() < 0.29 ? "tuned" : "standard");
  } else if (roll < 0.53) game.pickups.push({ x: enemy.x, y: enemy.y });
  effect(game, "ring", enemy, "#b9d4c6", enemy.radius + 16, 0.30);
  game.revision += 1;
}

function bolt(game, origin, direction, action, key, radius) {
  game.bolts.push({
    x: origin.x, y: origin.y, direction, travel: action.range + radius, damage: action.damage,
    color: game.role.color, radius, speed: 675, key,
  });
}

function areaHit(game, center, action) {
  effect(game, "ring", center, game.role.color, action.radius, 0.46);
  for (const enemy of game.enemies) {
    if (distance(center, enemy) <= action.radius + enemy.radius) hit(game, enemy, action.damage, "skill");
  }
}

function resolveCast(game, cast) {
  const player = game.player;
  const action = game.role[cast.key];
  const target = cast.target?.hp > 0 ? cast.target : nearest(game, player, action.range);
  const aim = target && distance(player, target) > 1 ? vector(player, target) : player.facing;
  player.facing = aim;
  switch (action.kind) {
    case "bolt":
      bolt(game, player, aim, action, "attack", game.roleId === "taoist" ? 6 : 4);
      break;
    case "sweep":
      effect(game, "sweep", player, game.role.color, action.range, 0.21, { angle: Math.atan2(aim.y, aim.x) });
      for (const enemy of game.enemies) {
        if (distance(player, enemy) > action.range + enemy.radius) continue;
        const dir = vector(player, enemy);
        if (dir.x * aim.x + dir.y * aim.y >= 0.30) hit(game, enemy, action.damage, "attack");
      }
      break;
    case "drone":
      game.drone = { ...toward(player, { x: -0.7, y: -0.7 }, 35), life: action.duration, cooldown: 0 };
      effect(game, "ring", player, game.role.color, 53, 0.35);
      break;
    case "charge":
      player.evade = action.range / DODGE.speed;
      player.grace = 0.37;
      player.burst = aim;
      player.charge = true;
      break;
    case "storm":
      areaHit(game, toward(player, aim, target ? Math.min(action.range, distance(player, target)) : 115), action);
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
    player.dodge = DODGE.interval;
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
      player.charge = false;
      areaHit(game, player, game.role.skill);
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
  const key = input.skill && player.skill <= 0 ? "skill" : input.attack && player.attack <= 0 ? "attack" : null;
  if (key && !player.cast && player.evade <= 0) {
    const action = game.role[key];
    player.cast = { key, time: action.windup, target: nearest(game, player, action.range) };
    player[key] = action.interval * (key === "skill" ? 0.92 ** game.ranks.skill : 1);
  }
}

function hurt(game, rawDamage) {
  if (game.player.grace > 0) return;
  const damage = Math.max(1, Math.round(rawDamage * 100 / (100 + 5 * stats(game).armor)));
  game.player.hp = Math.max(0, game.player.hp - damage);
  game.player.grace = 0.32;
  game.lastHurt = game.time;
  effect(game, "number", game.player, "#ffa69a", 0, 0.54, { damage });
}

function enemyStrike(game, enemy, dt) {
  enemy.strike.left -= dt;
  if (enemy.strike.left > 0) return;
  const strike = enemy.strike;
  if (distance(game.player, strike.point) <= strike.radius + game.player.radius) hurt(game, enemy.spec.damage);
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
  if (enemy.strike) return enemyStrike(game, enemy, dt);
  if (gap <= spec.aggro) enemy.active = true;
  else if (distance(enemy, enemy.home) > spec.aggro + 120 && gap > spec.aggro + 150) enemy.active = false;
  if (!enemy.active) {
    if (distance(enemy, enemy.home) > 4) move(game, enemy, vector(enemy, enemy.home), spec.speed * dt);
    return;
  }
  const frenzied = enemy.type === "boss" && enemy.hp <= spec.hp / 2;
  if (frenzied && !enemy.frenzied) {
    enemy.frenzied = true;
    notify(game, "失频体过载，留神扩大的红圈");
    effect(game, "ring", enemy, "#f9a1ea", 138, 0.75);
  }
  enemy.facing = vector(enemy, player);
  const reach = spec.ranged ?? enemy.radius + player.radius + (frenzied ? 32 : 18);
  if (gap <= reach) {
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
  const direction = { ...enemy.facing };
  for (const other of game.enemies) {
    if (other === enemy || other.hp <= 0 || distance(other, enemy) > other.radius + enemy.radius + 7) continue;
    const away = vector(other, enemy);
    direction.x += away.x * 0.38;
    direction.y += away.y * 0.38;
  }
  move(game, enemy, direction, spec.speed * dt * (frenzied ? 1.15 : 1));
}

function updateShots(game, dt) {
  for (const shot of game.bolts) {
    Object.assign(shot, toward(shot, shot.direction, shot.speed * dt));
    shot.travel -= shot.speed * dt;
    const target = nearest(game, shot, shot.radius);
    if (target) {
      hit(game, target, shot.damage, shot.key);
      shot.travel = 0;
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
  const follow = toward(game.player, { x: -0.73, y: -0.73 }, 37);
  const pace = Math.min(1, dt * 7);
  drone.x += (follow.x - drone.x) * pace;
  drone.y += (follow.y - drone.y) * pace;
  drone.cooldown -= dt;
  const action = game.role.skill;
  const target = nearest(game, drone, action.range);
  if (target && drone.cooldown <= 0) {
    bolt(game, drone, vector(drone, target), action, "skill", 5);
    drone.cooldown = action.cadence;
  }
}

export function tick(game, dt, input) {
  if (game.phase !== "play") return;
  game.time += dt;
  game.effects = game.effects.filter(fx => (fx.remaining -= dt) > 0);
  updatePlayer(game, dt, input);
  updateShots(game, dt);
  for (const enemy of game.enemies) updateEnemy(game, enemy, dt);
  game.enemies = game.enemies.filter(enemy => enemy.hp > 0);
  if (game.player.hp <= 0) game.phase = "down";
}
