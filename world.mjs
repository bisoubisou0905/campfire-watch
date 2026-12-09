export const DIFFICULTIES = {
  survey: { name: "巡查", hp: 1, damage: 1, xp: 1, gearBonus: 0, itemLevelBonus: 0 },
  deep: { name: "深雾", hp: 1.42, damage: 1.27, xp: 1.25, gearBonus: 8, itemLevelBonus: 1 },
};

export function newSeed() {
  return Math.floor(Math.random() * 0x100000000);
}

const GRID = { columns: 5, rows: 4, pitchX: 296, pitchY: 242 };
const DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const TYPES = {
  pumps: { floor: "#354849", pattern: ["brute", "stray", "flare"] },
  stores: { floor: "#47483c", pattern: ["stray", "stray", "flare"] },
  controls: { floor: "#383f50", pattern: ["flare", "brute"] },
};

function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function room(column, row, id, parent = null) {
  return {
    id, column, row, parent, depth: parent ? parent.depth + 1 : 0, neighbors: [],
    x: (column + 0.5) * GRID.pitchX, y: (row + 0.5) * GRID.pitchY, width: 238, height: 184,
  };
}

function connect(rooms, parent, column, row) {
  const child = room(column, row, rooms.length, parent);
  parent.neighbors.push(child.id);
  child.neighbors.push(parent.id);
  rooms.push(child);
}

function hall(a, b) {
  const thickness = 100;
  return {
    x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
    width: Math.abs(a.x - b.x) + thickness, height: Math.abs(a.y - b.y) + thickness,
  };
}

export function generatePassage(seed) {
  const random = generator(seed);
  const entry = room(2, 3, 0);
  const rooms = [entry];
  const first = random() < 0.5 ? -1 : 1;
  connect(rooms, entry, entry.column + first, entry.row);
  connect(rooms, entry, entry.column, entry.row - 1);
  while (rooms.length < 7) {
    const free = [];
    for (const parent of rooms) {
      for (const [dx, dy] of DIRECTIONS) {
        const column = parent.column + dx;
        const row = parent.row + dy;
        if (column < 0 || column >= GRID.columns || row < 0 || row >= GRID.rows) continue;
        if (rooms.some(candidate => candidate.column === column && candidate.row === row)) continue;
        free.push({ parent, column, row });
      }
    }
    const choice = free[Math.floor(random() * free.length)];
    connect(rooms, choice.parent, choice.column, choice.row);
  }
  const bossRoom = rooms.reduce((furthest, candidate) => candidate.depth > furthest.depth ? candidate : furthest, entry);
  const cacheRoom = rooms.find(candidate => candidate !== bossRoom && candidate !== entry && candidate.neighbors.length === 1);
  const spawns = { south: { x: entry.x, y: entry.y + 49 }, relay: { x: entry.x + 51, y: entry.y + 22 } };
  const landmarks = [
    { id: "lift-back", kind: "exit", x: entry.x, y: entry.y + 75, name: "返回旧观测站", next: "station", arrival: "lift" },
    { id: "tunnels-relay", kind: "relay", x: entry.x + 72, y: entry.y - 42, name: "地下中继点" },
    { id: "aux-panel", kind: "passageTerminal", x: bossRoom.x, y: bossRoom.y - 60, name: "重启地下中继器" },
    { id: "utility-locker", kind: "cache", x: cacheRoom.x + 56, y: cacheRoom.y - 42, name: "开检修备件柜", loot: "shell" },
  ];
  const enemies = [];
  const props = [];
  const templates = Object.values(TYPES);
  for (const candidate of rooms) {
    const template = templates[Math.floor(random() * templates.length)];
    candidate.floor = candidate === bossRoom ? "#523e4c" : template.floor;
    for (const dx of [-88, 88]) props.push({ kind: "lamp", x: candidate.x + dx, y: candidate.y - 54, radius: 8 });
    if (candidate === entry) continue;
    if (candidate === bossRoom) {
      enemies.push(["core", candidate.x, candidate.y + 12], ["stray", candidate.x - 65, candidate.y + 48]);
      continue;
    }
    const pack = candidate === cacheRoom ? ["elite", "flare"] : template.pattern;
    pack.forEach((type, i) => enemies.push([type, candidate.x + (i - 1) * 57, candidate.y + (i % 2 ? 38 : -38)]));
  }
  const links = rooms.slice(1).map(child => [child.parent, child]);
  return {
    name: "地下中继廊道", width: GRID.columns * GRID.pitchX, height: GRID.rows * GRID.pitchY,
    rooms, halls: links.map(([a, b]) => hall(a, b)), spawns, props, landmarks, enemies,
    routes: links.map(([a, b]) => [[a.x, a.y], [b.x, b.y]]),
  };
}

function inRect(point, rect, margin = 0) {
  return Math.abs(point.x - rect.x) + margin <= rect.width / 2
    && Math.abs(point.y - rect.y) + margin <= rect.height / 2;
}

export function canStand(area, point, margin = 0) {
  if (!area.rooms) return true;
  return area.rooms.some(rect => inRect(point, rect, margin)) || area.halls.some(rect => inRect(point, rect, margin));
}

export function clearLine(area, from, to, margin = 0) {
  if (!area.rooms) return true;
  const segments = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 18);
  for (let i = 1; i <= segments; i += 1) {
    const ratio = i / segments;
    if (!canStand(area, { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio }, margin)) return false;
  }
  return true;
}

function closestRoom(area, point) {
  const squared = other => (other.x - point.x) ** 2 + (other.y - point.y) ** 2;
  return area.rooms.reduce((best, candidate) => squared(candidate) < squared(best) ? candidate : best);
}

export function pathPoint(area, from, to, margin) {
  if (clearLine(area, from, to, margin)) return to;
  const start = closestRoom(area, from);
  const goal = closestRoom(area, to);
  const queue = [[start.id]];
  const seen = new Set([start.id]);
  for (const path of queue) {
    const id = path.at(-1);
    if (id === goal.id) {
      for (const next of [...path].reverse()) {
        const node = area.rooms[next];
        if (clearLine(area, from, node, margin)) return node;
      }
      return start;
    }
    for (const neighbor of area.rooms[id].neighbors) {
      if (seen.has(neighbor)) continue;
      seen.add(neighbor);
      queue.push([...path, neighbor]);
    }
  }
  return start;
}
