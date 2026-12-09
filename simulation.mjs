export const STEP = 1 / 60;
export const FIELD = { width: 1080, height: 740 };
export const FIRE = { x: 540, y: 370, radius: 26, maxHp: 120 };
export const PROPS = [
  { kind: "tent", x: 307, y: 267, radius: 36, color: "#42948a" },
  { kind: "tent", x: 733, y: 535, radius: 37, color: "#a97b50" },
  { kind: "van", x: 757, y: 240, radius: 42 },
  { kind: "table", x: 330, y: 492, radius: 24 },
  { kind: "lamp", x: 415, y: 300, radius: 8 },
  { kind: "lamp", x: 664, y: 432, radius: 8 },
];

export const ROLES = {
  taoist: {
    name: "道士", symbol: "符", color: "#82e8d9", style: "远程术法",
    description: "飞符点杀 · 雷圈清场", hp: 90, speed: 233,
    attack: { name: "飞符", windup: 0.12, interval: 0.52, damage: 24, range: 370 },
    skill: { name: "引雷阵", windup: 0.23, interval: 6, damage: 52, range: 225, radius: 102 },
  },
  athlete: {
    name: "体育生", symbol: "冲", color: "#ffc377", style: "近身爆发",
    description: "近战横扫 · 橄榄球冲锋", hp: 133, speed: 252,
    attack: { name: "横扫", windup: 0.1, interval: 0.46, damage: 33, range: 92 },
    skill: { name: "冲锋", windup: 0.09, interval: 5, damage: 46, range: 139, radius: 83 },
  },
  technician: {
    name: "营地技师", symbol: "械", color: "#e0b2f9", style: "部署控场",
    description: "快速脉冲 · 自动哨机", hp: 107, speed: 225,
    attack: { name: "脉冲枪", windup: 0.07, interval: 0.29, damage: 13, range: 310 },
    skill: { name: "哨机部署", windup: 0.18, interval: 8, damage: 13, range: 260, duration: 6, cadence: 0.5 },
  },
};

const ENEMIES = {
  scout: { hp: 43, speed: 108, damage: 9, radius: 15, reach: 31, windup: 0.45, interval: 1.39, drop: 1 },
  ram: { hp: 80, speed: 84, damage: 17, radius: 22, reach: 42, windup: 0.7, interval: 1.78, drop: 2 },
  warden: { hp: 248, speed: 79, damage: 27, radius: 33, reach: 58, windup: 0.95, interval: 2.08, drop: 4 },
};

export const WAVES = [
  { name: "雾起", pattern: ["scout", "scout", "scout", "scout", "scout", "ram"], gap: 1.08 },
  { name: "封路", pattern: ["scout", "ram", "scout", "scout", "ram", "scout", "ram", "scout"], gap: 0.79 },
  { name: "守夜人", pattern: ["scout", "ram", "scout", "warden", "scout", "ram", "scout", "ram", "scout"], gap: 0.70 },
];

export const UPGRADES = {
  rest: { name: "补给", description: "回复 30 角色生命 · 修复 15 营火", cost: 0 },
  power: { name: "强化装备", description: "本局基础伤害提高 20%", cost: 4 },
  tempo: { name: "检修装置", description: "本局职业技能冷却缩短 20%", cost: 4 },
};

export const DODGE = { duration: 0.19, speed: 660, interval: 2.4 };
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const vector = (from, to) => {
  const length = distance(from, to);
  return length ? { x: (to.x - from.x) / length, y: (to.y - from.y) / length } : { x: 0, y: 0 };
};
const toward = (from, direction, length) => ({ x: from.x + direction.x * length, y: from.y + direction.y * length });

export function createGame(roleId) {
  const role = ROLES[roleId];
  return {
    roleId, role, phase: "camp", time: 0, wave: 0, waveTime: 0, nextSpawn: 0, spawnIndex: 0,
    fire: { ...FIRE, hp: FIRE.maxHp }, scrap: 0, kills: 0, power: 0, tempo: 0,
    player: {
      x: 540, y: 435, hp: role.hp, radius: 14, facing: { x: 0, y: -1 }, move: 0,
      attack: 0, skill: 0, dodge: 0, evade: 0, grace: 0, cast: null, dodgeDirection: null,
    },
    enemies: [], bolts: [], pickups: [], effects: [], drone: null,
  };
}

export function startWave(game) {
  game.wave += 1;
  game.waveTime = 0;
  game.nextSpawn = 0.35;
  game.spawnIndex = 0;
  game.phase = "wave";
}

export function chooseUpgrade(game, key) {
  const upgrade = UPGRADES[key];
  if (game.phase !== "intermission" || !upgrade || game.scrap < upgrade.cost) return false;
  game.scrap -= upgrade.cost;
  if (key === "rest") {
    game.player.hp = Math.min(game.role.hp, game.player.hp + 30);
    game.fire.hp = Math.min(FIRE.maxHp, game.fire.hp + 15);
  } else {
    game[key] += 1;
  }
  startWave(game);
  return true;
}

function move(entity, direction, step, obstacles) {
  const next = toward(entity, direction, step);
  entity.x = clamp(next.x, 35, FIELD.width - 35);
  entity.y = clamp(next.y, 42, FIELD.height - 42);
  for (const obstacle of obstacles) {
    const gap = obstacle.radius + entity.radius + 3;
    const length = distance(obstacle, entity);
    if (length > 0 && length < gap) {
      const outside = toward(obstacle, vector(obstacle, entity), gap);
      entity.x = outside.x;
      entity.y = outside.y;
    }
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

function hit(game, enemy, baseDamage) {
  enemy.hp -= Math.round(baseDamage * (1 + game.power * 0.20));
  enemy.flash = 0.10;
  effect(game, "spark", enemy, game.role.color, enemy.radius + 8, 0.19);
  if (enemy.hp <= 0) {
    game.kills += 1;
    game.pickups.push({ x: enemy.x, y: enemy.y, value: enemy.spec.drop });
    effect(game, "ring", enemy, "#bfe8c3", enemy.radius + 18, 0.36);
  }
}

function bolt(game, origin, dir, attack, color, radius) {
  game.bolts.push({
    x: origin.x, y: origin.y, direction: dir, travel: attack.range + radius, damage: attack.damage, color, radius,
    speed: 675,
  });
}

function resolvePlayerCast(game, cast) {
  const player = game.player;
  const role = game.role;
  const attack = role[cast.key];
  const locked = cast.target?.hp > 0 ? cast.target : nearest(game, player, attack.range);
  const aim = locked ? vector(player, locked) : player.facing;
  player.facing = aim;

  if (cast.key === "attack" && game.roleId !== "athlete") {
    bolt(game, player, aim, attack, role.color, game.roleId === "taoist" ? 6 : 4);
    return;
  }
  if (cast.key === "attack") {
    effect(game, "sweep", player, role.color, attack.range, 0.22, { angle: Math.atan2(aim.y, aim.x) });
    for (const enemy of game.enemies) {
      if (enemy.hp <= 0 || distance(player, enemy) > attack.range + enemy.radius) continue;
      const dir = vector(player, enemy);
      if (dir.x * aim.x + dir.y * aim.y >= 0.32) hit(game, enemy, attack.damage);
    }
    return;
  }
  if (game.roleId === "technician") {
    game.drone = { x: player.x, y: player.y, life: attack.duration, cooldown: 0 };
    effect(game, "ring", player, role.color, 52, 0.45);
    return;
  }
  if (game.roleId === "athlete") {
    move(player, aim, attack.range, [FIRE, ...PROPS]);
    player.grace = Math.max(player.grace, 0.34);
  }
  const center = game.roleId === "athlete" ? player : toward(player, aim, locked ? Math.min(attack.range, distance(player, locked)) : 110);
  effect(game, "ring", center, role.color, attack.radius, 0.48);
  for (const enemy of game.enemies) {
    if (enemy.hp > 0 && distance(center, enemy) <= attack.radius + enemy.radius) hit(game, enemy, attack.damage);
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
    player.grace = Math.max(player.grace, DODGE.duration + 0.10);
    player.dodgeDirection = direction;
    player.cast = null;
    effect(game, "ring", player, "#bbded0", 31, 0.23);
  }
  player.move = moving;
  if (player.evade > 0) {
    player.evade -= dt;
    move(player, player.dodgeDirection, DODGE.speed * dt, [FIRE, ...PROPS]);
    return;
  }
  if (moving > 0) move(player, direction, game.role.speed * Math.min(1, moving) * dt * (player.cast ? 0.55 : 1), [FIRE, ...PROPS]);
  if (player.cast) {
    player.cast.time -= dt;
    if (player.cast.time <= 0) {
      resolvePlayerCast(game, player.cast);
      player.cast = null;
    }
  }
  const key = input.skill && player.skill <= 0 ? "skill" : input.attack && player.attack <= 0 ? "attack" : null;
  if (key && !player.cast) {
    const action = game.role[key];
    player.cast = { key, time: action.windup, target: nearest(game, player, action.range) };
    player[key] = action.interval * (key === "skill" ? 0.80 ** game.tempo : 1);
  }
}

function spawnEnemy(game, type) {
  const spec = ENEMIES[type];
  const angle = (game.spawnIndex * 2.39996 + game.wave * 0.8) % (2 * Math.PI);
  game.enemies.push({
    x: FIELD.width / 2 + Math.cos(angle) * 456, y: FIELD.height / 2 + Math.sin(angle) * 302,
    type, spec, hp: spec.hp, radius: spec.radius, time: 0, cooldown: 0.35,
    strike: null, flash: 0, facing: { x: 0, y: 1 },
  });
}

function updateEnemy(game, enemy, dt) {
  enemy.time += dt;
  enemy.flash = Math.max(0, enemy.flash - dt);
  enemy.cooldown = Math.max(0, enemy.cooldown - dt);
  if (enemy.strike) {
    enemy.strike.left -= dt;
    if (enemy.strike.left > 0) return;
    const target = enemy.strike.point;
    const radius = enemy.spec.reach;
    if (distance(game.player, target) <= radius + game.player.radius && game.player.grace <= 0) {
      game.player.hp = Math.max(0, game.player.hp - enemy.spec.damage);
      game.player.grace = 0.38;
    }
    if (distance(game.fire, target) <= radius + 11) {
      game.fire.hp = Math.max(0, game.fire.hp - Math.round(enemy.spec.damage * 0.8));
    }
    effect(game, "ring", target, "#f29184", radius, 0.22);
    enemy.strike = null;
    return;
  }

  const toPlayer = distance(enemy, game.player);
  const playerPriority = enemy.type === "scout" ? 215 : 137;
  const target = toPlayer < playerPriority ? game.player : game.fire;
  const gap = distance(enemy, target);
  enemy.facing = vector(enemy, target);
  if (gap <= enemy.radius + target.radius + 13) {
    if (enemy.cooldown <= 0) {
      enemy.strike = { left: enemy.spec.windup, point: { x: target.x, y: target.y } };
      enemy.cooldown = enemy.spec.interval;
    }
  } else {
    // Slight repulsion keeps a wave from collapsing into one overlapping target.
    const direction = { ...enemy.facing };
    for (const peer of game.enemies) {
      if (peer === enemy || peer.hp <= 0) continue;
      const separation = distance(peer, enemy);
      if (separation <= 1 || separation > peer.radius + enemy.radius + 9) continue;
      const away = vector(peer, enemy);
      direction.x += away.x * 0.29;
      direction.y += away.y * 0.29;
    }
    move(enemy, direction, enemy.spec.speed * dt, PROPS);
  }
}

function updateBolts(game, dt) {
  for (const shot of game.bolts) {
    const travel = shot.speed * dt;
    shot.x += shot.direction.x * travel;
    shot.y += shot.direction.y * travel;
    shot.travel -= travel;
    const enemy = nearest(game, shot, shot.radius);
    if (enemy) {
      hit(game, enemy, shot.damage);
      shot.travel = 0;
    }
  }
  game.bolts = game.bolts.filter(shot => shot.travel > 0);
  const drone = game.drone;
  if (!drone) return;
  drone.life -= dt;
  if (drone.life <= 0) {
    game.drone = null;
    return;
  }
  drone.cooldown -= dt;
  if (drone.cooldown > 0) return;
  const action = game.role.skill;
  const target = nearest(game, drone, action.range);
  if (target) {
    bolt(game, drone, vector(drone, target), action, game.role.color, 5);
    drone.cooldown = action.cadence;
  }
}

function collectScrap(game, dt) {
  for (const item of game.pickups) {
    const gap = distance(item, game.player);
    if (gap <= 20) {
      game.scrap += item.value;
      item.value = 0;
      effect(game, "spark", game.player, "#ffdd85", 24, 0.24);
    } else if (gap < 88) {
      const next = toward(item, vector(item, game.player), Math.min(gap, 330 * dt));
      item.x = next.x;
      item.y = next.y;
    }
  }
  game.pickups = game.pickups.filter(item => item.value > 0);
}

export function tick(game, dt, input) {
  if (!["camp", "wave", "salvage"].includes(game.phase)) return;
  game.time += dt;
  game.effects = game.effects.filter(fx => (fx.remaining -= dt) > 0);
  if (game.phase === "camp") {
    updatePlayer(game, dt, input);
    updateBolts(game, dt);
    return;
  }
  if (game.phase === "salvage") {
    updatePlayer(game, dt, input);
    updateBolts(game, dt);
    collectScrap(game, dt);
    game.salvageTime -= dt;
    if (game.salvageTime <= 0 || game.pickups.length === 0) {
      game.phase = "intermission";
      game.bolts = [];
      game.pickups = [];
      game.drone = null;
    }
    return;
  }

  const wave = WAVES[game.wave - 1];
  game.waveTime += dt;
  if (game.spawnIndex < wave.pattern.length && game.waveTime >= game.nextSpawn) {
    spawnEnemy(game, wave.pattern[game.spawnIndex]);
    game.spawnIndex += 1;
    game.nextSpawn += wave.gap;
  }
  updatePlayer(game, dt, input);
  updateBolts(game, dt);
  game.enemies = game.enemies.filter(enemy => enemy.hp > 0);
  for (const enemy of game.enemies) updateEnemy(game, enemy, dt);
  collectScrap(game, dt);

  if (game.player.hp <= 0 || game.fire.hp <= 0) game.phase = "lost";
  else if (game.spawnIndex === wave.pattern.length && game.enemies.length === 0) {
    if (game.wave === WAVES.length) {
      game.scrap += game.pickups.reduce((total, item) => total + item.value, 0);
      game.pickups = [];
      game.phase = "won";
    } else {
      game.salvageTime = 7;
      game.phase = "salvage";
    }
  }
}
