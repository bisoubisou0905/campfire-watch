import { FIRE, QUALITY } from "./content.mjs?v=5";
import { clamp, distance, objective } from "./simulation.mjs?v=5";

const TAU = Math.PI * 2;
const circle = (ctx, x, y, radius, color) => ellipse(ctx, x, y, radius, radius, color);

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function line(ctx, color, width, ...points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
}

function glow(ctx, x, y, radius, inner, outer) {
  const color = ctx.createRadialGradient(x, y, 0, x, y, radius);
  color.addColorStop(0, inner);
  color.addColorStop(1, outer);
  circle(ctx, x, y, radius, color);
}

function tree(ctx, x, y, size, shade) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ellipse(ctx, 11, 3, 26, 10, "#0817147e");
  ctx.fillStyle = "#2d342a";
  ctx.fillRect(-3, -17, 6, 20);
  for (const [height, width] of [[10, 26], [24, 21], [37, 15]]) {
    polygon(ctx, shade ? "#254d3c" : "#1c3b32", [[0, -height - 20], [-width, -height + 13], [width, -height + 16]]);
    polygon(ctx, "#0d2b23", [[0, -height - 20], [width, -height + 16], [5, -height + 8]]);
  }
  ctx.restore();
}

function drawTerrain(areaId, field) {
  const terrain = document.createElement("canvas");
  terrain.width = field.width;
  terrain.height = field.height;
  const ctx = terrain.getContext("2d");
  ctx.lineCap = "round";
  let seed = 9147 + field.width;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  if (areaId === "tunnels") {
    ctx.fillStyle = "#101a20";
    ctx.fillRect(0, 0, field.width, field.height);
    for (const corridor of field.halls) {
      const { x, y, width, height } = corridor;
      ctx.fillStyle = "#33484a";
      ctx.fillRect(x - width / 2, y - height / 2, width, height);
      ctx.save();
      ctx.setLineDash([8, 9]);
      if (width > height) line(ctx, "#85816d", 2, [x - width / 2, y], [x + width / 2, y]);
      else line(ctx, "#85816d", 2, [x, y - height / 2], [x, y + height / 2]);
      ctx.restore();
    }
    for (const chamber of field.rooms) {
      const { x, y, width, height } = chamber;
      const left = x - width / 2;
      const top = y - height / 2;
      ctx.fillStyle = chamber.floor;
      ctx.fillRect(left, top, width, height);
      for (let row = 0; row < 5; row += 1) {
        for (let column = 0; column < 7; column += 1) {
          ctx.fillStyle = random() > 0.65 ? "#cad5c715" : "#122b3326";
          ctx.fillRect(left + 3 + column * 33, top + 3 + row * 35, 31, 33);
        }
      }
      line(ctx, "#a8b38e77", 3, [left + 9, top + 8], [left + width - 9, top + 8]);
      line(ctx, "#091a2482", 3, [left + 9, top + height - 8], [left + width - 9, top + height - 8]);
      glow(ctx, x, y, 108, chamber.id % 2 ? "#68e5cd28" : "#dab38527", "#91c7c500");
      for (const dx of [-90, 90]) {
        ctx.fillStyle = "#1e333b";
        ctx.fillRect(x + dx - 9, y + 52, 18, 10);
      }
    }
    return terrain;
  }

  if (areaId === "station") {
    ctx.fillStyle = "#172120";
    ctx.fillRect(0, 0, field.width, field.height);
    ctx.fillStyle = "#39423d";
    ctx.fillRect(164, 98, 822, 566);
    ctx.fillRect(456, 610, 238, 142);
    for (let y = 106; y < 655; y += 44) {
      for (let x = 171; x < 977; x += 51) {
        ctx.fillStyle = random() > 0.75 ? "#444f47" : "#3d4841";
        ctx.fillRect(x, y, 48, 41);
      }
    }
    for (const x of [177, 972]) line(ctx, "#a38a56", 4, [x, 110], [x, 650]);
    for (const x of [400, 750]) {
      ctx.setLineDash([15, 14]);
      line(ctx, "#ab9564", 3, [x, 143], [x, 665]);
      ctx.setLineDash([]);
    }
    for (const x of [325, 825]) {
      for (const y of [235, 522]) glow(ctx, x, y, 179, "#4fc8c340", "#4fc8c300");
    }
    glow(ctx, 575, 240, 276, "#aa71b04d", "#aa71b000");
    return terrain;
  }

  if (areaId === "trail") {
    ctx.fillStyle = "#23382d";
    ctx.fillRect(0, 0, field.width, field.height);
    const basin = ctx.createRadialGradient(735, 510, 110, 735, 510, 790);
    basin.addColorStop(0, "#435746");
    basin.addColorStop(1, "#182e28");
    ctx.fillStyle = basin;
    ctx.fillRect(0, 0, field.width, field.height);
    ellipse(ctx, 1071, 842, 177, 115, "#203e3b");
    ctx.strokeStyle = "#727360";
    ctx.lineWidth = 93;
    ctx.beginPath();
    ctx.moveTo(158, 920);
    ctx.bezierCurveTo(420, 786, 572, 713, 658, 603);
    ctx.bezierCurveTo(825, 373, 1154, 480, 1372, 148);
    ctx.stroke();
    ctx.strokeStyle = "#85826c";
    ctx.lineWidth = 42;
    ctx.stroke();
    ctx.strokeStyle = "#625f4c";
    ctx.lineWidth = 42;
    ctx.beginPath();
    ctx.moveTo(656, 605);
    ctx.bezierCurveTo(768, 664, 883, 799, 1075, 812);
    ctx.stroke();
    for (let i = 0; i < 7200; i += 1) {
      const x = random() * field.width;
      const y = random() * field.height;
      ctx.fillStyle = i % 4 ? "#adbb902f" : "#0c211d40";
      ctx.fillRect(x, y, 1.4 + random() * 4, 1 + random() * 2);
    }
    for (const [cx, cy, rx, ry] of [[252, 269, 200, 198], [799, 155, 230, 104], [1164, 165, 122, 94], [510, 956, 160, 40], [1320, 712, 114, 116]]) {
      const grove = Array.from({ length: 29 }, () => ({
        x: cx + (random() * 2 - 1) * rx, y: cy + (random() * 2 - 1) * ry, size: 0.70 + random() * 0.84,
      })).sort((a, b) => a.y - b.y);
      for (let i = 0; i < grove.length; i += 1) tree(ctx, grove[i].x, grove[i].y, grove[i].size, i % 2);
    }
    return terrain;
  }

  ctx.fillStyle = "#253c32";
  ctx.fillRect(0, 0, field.width, field.height);
  const clearing = ctx.createRadialGradient(540, 370, 80, 540, 370, 510);
  clearing.addColorStop(0, "#6b6850");
  clearing.addColorStop(0.58, "#405344");
  clearing.addColorStop(1, "#18342c");
  ctx.fillStyle = clearing;
  ctx.fillRect(0, 0, field.width, field.height);
  ctx.strokeStyle = "#69705a";
  ctx.lineWidth = 76;
  ctx.beginPath();
  ctx.moveTo(-40, 581);
  ctx.bezierCurveTo(285, 549, 250, 355, 515, 365);
  ctx.bezierCurveTo(700, 387, 770, 487, 1120, 245);
  ctx.stroke();
  ctx.strokeStyle = "#777863";
  ctx.lineWidth = 42;
  ctx.stroke();
  ctx.strokeStyle = "#636955";
  ctx.lineWidth = 41;
  ctx.beginPath();
  ctx.moveTo(690, 765);
  ctx.quadraticCurveTo(552, 542, 548, 372);
  ctx.quadraticCurveTo(556, 245, 428, -20);
  ctx.stroke();
  ellipse(ctx, 539, 370, 110, 86, "#797762");
  ellipse(ctx, 539, 370, 92, 73, "#837d65");

  for (let i = 0; i < 5200; i += 1) {
    const x = random() * field.width;
    const y = random() * field.height;
    const length = random() * 4 + 1;
    if (i % 6 === 0) {
      line(ctx, "#9ba77932", 1, [x, y], [x + length, y - length * 1.1]);
    } else {
      ctx.fillStyle = i % 2 ? "#d4cda620" : "#142e2757";
      ctx.fillRect(x, y, length, length * 0.55);
    }
  }

  const trees = [];
  for (let i = 0; i < 178; i += 1) {
    const x = random() * field.width;
    const y = 22 + random() * (field.height - 10);
    if (x > 108 && x < 968 && y > 104 && y < 646) continue;
    if ((x > 390 && x < 480 && y < 120) || (x > 645 && x < 735 && y > 640)) continue;
    trees.push({ x, y, size: 0.54 + random() * 0.9, shade: random() > 0.45 });
  }
  for (const item of trees.sort((a, b) => a.y - b.y)) tree(ctx, item.x, item.y, item.size, item.shade);
  return terrain;
}

function drawProp(ctx, prop) {
  const { x, y, kind, color } = prop;
  ctx.save();
  ctx.translate(x, y);
  if (kind === "tent") {
    ellipse(ctx, 6, 9, 51, 31, "#15241fc4");
    line(ctx, "#d2d2ad91", 1, [-49, 29], [-14, -10], [45, 20]);
    polygon(ctx, "#253c36", [[-39, 17], [-25, -23], [25, -30], [43, 8], [19, 27]]);
    polygon(ctx, color, [[-36, 16], [-20, -25], [23, -30], [18, 24]]);
    polygon(ctx, "#668271", [[23, -30], [41, 8], [18, 24]]);
    polygon(ctx, "#1c3934", [[-9, 19], [-1, -17], [14, 23]]);
    polygon(ctx, "#f3bb76", [[-6, 16], [0, -11], [9, 18]]);
    line(ctx, "#f4fbeb61", 1.5, [-20, -25], [23, -30], [18, 24], [41, 8]);
  } else if (kind === "van") {
    ctx.rotate(-0.23);
    ellipse(ctx, 5, 8, 50, 30, "#11261fc4");
    for (const wx of [-28, 28]) {
      ctx.fillStyle = "#132720";
      ctx.fillRect(wx - 6, -25, 12, 49);
    }
    ctx.fillStyle = "#859b94";
    ctx.beginPath();
    ctx.roundRect(-43, -22, 87, 44, [7, 15, 15, 7]);
    ctx.fill();
    ctx.fillStyle = "#bac9be";
    ctx.fillRect(-35, -17, 47, 33);
    polygon(ctx, "#213e3c", [[18, -18], [33, -15], [37, 13], [18, 16]]);
    ctx.fillStyle = "#466461";
    ctx.fillRect(-25, -13, 28, 13);
    line(ctx, "#becbc4", 1.4, [12, -19], [12, 20]);
    line(ctx, "#ffcc82", 3, [38, -14], [40, -10]);
    line(ctx, "#ffcc82", 3, [40, 10], [38, 14]);
  } else if (kind === "table") {
    ellipse(ctx, 3, 3, 31, 18, "#15241faa");
    for (const offset of [-17, 17]) line(ctx, "#a68d65", 5, [-24, offset], [24, offset - 4]);
    polygon(ctx, "#b0986e", [[-24, -10], [23, -13], [24, 8], [-21, 12]]);
    line(ctx, "#836f53", 1.5, [-22, 0], [23, -4]);
    ctx.fillStyle = "#cbd4a9";
    ctx.fillRect(5, -6, 8, 5);
  } else if (kind === "rock") {
    ellipse(ctx, 2, 8, prop.radius * 1.2, prop.radius * 0.60, "#16352cab");
    polygon(ctx, "#6a786a", [[-45, 15], [-47, -13], [-27, -25], [28, -30], [50, -8], [32, 18]]);
    polygon(ctx, "#495a52", [[-45, 15], [-28, 1], [31, -14], [50, -8], [32, 18]]);
    line(ctx, "#abb39e57", 2, [-46, -13], [-27, -25], [28, -30]);
  } else if (kind === "generator") {
    ellipse(ctx, 5, 12, 51, 24, "#132729a8");
    ctx.fillStyle = "#6b7772";
    ctx.fillRect(-33, -27, 66, 43);
    ctx.fillStyle = "#273735";
    ctx.fillRect(-31, -8, 62, 23);
    line(ctx, "#93e1d2", 4, [-24, -18], [18, -18]);
    for (const offset of [-19, -6, 7, 20]) line(ctx, "#4f605c", 2, [offset, 0], [offset, 9]);
  } else {
    glow(ctx, 0, -8, 72, "#ffd79b60", "#ffd79b00");
    line(ctx, "#3a433a", 4, [0, 2], [0, -25], [5, -28]);
    circle(ctx, 6, -26, 4, "#fff0ba");
  }
  ctx.restore();
}

function drawFire(ctx, game) {
  const { x, y } = FIRE;
  const time = game.time;
  ctx.save();
  glow(ctx, x, y - 8, 130 + Math.sin(time * 5) * 5, "#ffa64c81", "#ffa64c00");
  ctx.restore();
  ellipse(ctx, x, y + 3, 34, 24, "#483e2c");
  for (let i = 0; i < 12; i += 1) {
    const angle = i * TAU / 12;
    ellipse(ctx, x + Math.cos(angle) * 25, y + Math.sin(angle) * 17, 6, 4.5, i % 2 ? "#9c9277" : "#b7a58a");
  }
  line(ctx, "#7c4c30", 6, [x - 14, y + 6], [x + 13, y - 3]);
  line(ctx, "#58382b", 6, [x + 11, y + 8], [x - 14, y - 5]);
  const sway = Math.sin(time * 11) * 5;
  polygon(ctx, "#ff8c46", [[x - 14, y], [x - 11, y - 13], [x - 4, y - 9], [x + sway, y - 33], [x + 10, y - 17], [x + 14, y - 2], [x + 4, y + 4]]);
  polygon(ctx, "#ffe39a", [[x - 8, y + 1], [x - 4, y - 8], [x + sway * 0.5, y - 22], [x + 7, y - 7], [x + 8, y + 2]]);
  for (let i = 0; i < 7; i += 1) {
    const life = (time * 0.63 + i * 0.161) % 1;
    circle(ctx, x + Math.sin(i * 2.5 + life * 2) * life * 24, y - 17 - life * 55, 1.9 - life, "#ffca81");
  }
}

function drawPlayer(ctx, game) {
  const player = game.player;
  const { x, y, facing } = player;
  const color = game.role.color;
  const pose = Math.sin(game.time * 22) * Math.min(player.move || 0, 1);
  ctx.save();
  ctx.translate(x, y);
  if (player.grace > 0 && Math.floor(game.time * 22) % 2 === 0) ctx.globalAlpha = 0.63;
  ellipse(ctx, 4, 3, 18, 10, "#112c27a2");
  ctx.rotate(Math.atan2(facing.y, facing.x) + Math.PI / 2);
  line(ctx, "#182c2d", 5, [-6, 4 + pose * 4], [-6, 11 + pose * 4]);
  line(ctx, "#182c2d", 5, [6, 4 - pose * 4], [6, 11 - pose * 4]);
  ellipse(ctx, 0, 0, game.roleId === "athlete" ? 14 : 11, 9, color);
  line(ctx, "#2b4240", 2, [-4, -4], [-5, 6]);
  line(ctx, "#2b4240", 2, [4, -4], [5, 6]);
  circle(ctx, 0, -8, 6.2, "#f6cfab");
  ellipse(ctx, 0, -11, 6, 3, "#233b39");
  if (game.roleId === "taoist") {
    line(ctx, "#f0e9c1", 4, [10, 0], [12, -12]);
    circle(ctx, 12, -13, 4, "#a3fff1");
  } else if (game.roleId === "athlete") {
    line(ctx, "#bad1bb", 4, [12, 2], [17, -3]);
  } else {
    line(ctx, "#303b53", 6, [9, 0], [10, -12]);
    circle(ctx, 10, -13, 2.5, "#f0d9f8");
  }
  ctx.restore();
  polygon(ctx, color, [[x, y - 27], [x - 4, y - 34], [x + 4, y - 34]]);
}

function drawEnemy(ctx, enemy) {
  const { x, y, radius, spec } = enemy;
  const colors = { stray: "#9caaca", brute: "#b381a0", boss: "#c189cc", flare: "#88cbed", elite: "#d7af71", core: "#ed9ad2" };
  const height = radius * 1.14 + Math.sin(enemy.time * 11) * 2;
  ellipse(ctx, x + 4, y + 2, radius * 1.1, radius * 0.65, "#10202dbb");
  glow(ctx, x, y - 8, radius * 1.6, "#bf94ec39", "#bf94ec00");
  polygon(ctx, enemy.flash > 0 ? "#f7f7e4" : colors[enemy.type], [
    [x, y - height - radius * 0.35], [x - radius * 0.86, y - height * 0.56], [x - radius * 0.68, y + 5],
    [x + radius * 0.72, y + 3], [x + radius, y - height * 0.54],
  ]);
  polygon(ctx, "#272b45", [
    [x - radius * 0.49, y - height * 0.66], [x + radius * 0.55, y - height * 0.72],
    [x + radius * 0.34, y - height * 0.07], [x - radius * 0.34, y - height * 0.07],
  ]);
  const eyeX = x + enemy.facing.x * 4;
  const eyeY = y - height * 0.5 + enemy.facing.y * 2;
  circle(ctx, eyeX - radius * 0.19, eyeY, Math.max(1.7, radius * 0.10), "#fff5c2");
  circle(ctx, eyeX + radius * 0.22, eyeY, Math.max(1.7, radius * 0.10), "#fff5c2");
  if (enemy.hp < spec.hp || spec.boss || enemy.type === "elite") {
    ctx.fillStyle = "#293439";
    ctx.fillRect(x - radius, y - height - 17, radius * 2, 4);
    ctx.fillStyle = "#f3a6a7";
    ctx.fillRect(x - radius, y - height - 17, radius * 2 * enemy.hp / spec.hp, 4);
    if (spec.boss || enemy.type === "elite") {
      ctx.font = "bold 15px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff0d7";
      ctx.fillText(spec.name, x, y - height - 23);
    }
  }
}

function drawLandmark(ctx, point, opened) {
  const { x, y, kind } = point;
  if (kind === "rest") return;
  if (kind === "relay") {
    glow(ctx, x, y, 52, "#78dcca55", "#78dcca00");
    ellipse(ctx, x, y + 4, 20, 11, "#213d38");
    line(ctx, "#7ac6b9", 4, [x - 14, y - 2], [x, y - 25], [x + 14, y - 2], [x - 14, y - 2]);
    circle(ctx, x, y - 9, 3, opened ? "#b6ffdf" : "#b0c6a7");
    return;
  }
  if (kind === "workshop") {
    ellipse(ctx, x + 2, y + 3, 32, 12, "#23342d");
    polygon(ctx, "#a48a64", [[x - 26, y - 17], [x + 26, y - 17], [x + 23, y + 3], [x - 23, y + 3]]);
    line(ctx, "#263a3c", 4, [x - 10, y - 14], [x, y - 14], [x + 6, y - 7]);
    circle(ctx, x + 14, y - 7, 3, "#f6d18e");
    return;
  }
  if (kind === "cache") {
    ellipse(ctx, x + 1, y + 8, 21, 13, "#1b3428");
    ctx.fillStyle = opened ? "#5d574a" : "#bc9256";
    ctx.fillRect(x - 15, y - 10, 30, 20);
    line(ctx, "#e3c387", 2, [x - 15, y - 3], [x + 15, y - 3]);
    line(ctx, "#57403c", 4, [x, y - 4], [x, y + 4]);
    return;
  }
  glow(ctx, x, y, 64, "#9ddbbb54", "#9ddbbb00");
  line(ctx, "#11292a", 7, [x - 18, y + 2], [x - 18, y - 23], [x + 18, y - 23], [x + 18, y + 2]);
  line(ctx, opened ? "#9ddbbb" : "#ead89f", 3, [x - 15, y - 22], [x + 15, y - 22]);
  polygon(ctx, "#f5dc9a", [[x, y - 55], [x + 5, y - 49], [x, y - 43], [x - 5, y - 49]]);
  if (kind === "terminal" || kind === "passageTerminal") line(ctx, "#67bba3", 6, [x - 10, y - 12], [x + 10, y - 12]);
}

function drawNavigation(ctx, game, camera, width, height, scale) {
  const point = objective(game).point;
  if (point) {
    const x = (point.x - camera.x) * scale + width / 2;
    const y = (point.y - camera.y) * scale + height / 2;
    const edgeX = clamp(x, 22, width - 22);
    const edgeY = clamp(y, width < 600 ? 118 : 106, height - (height > 460 ? 204 : 113));
    if (edgeX !== x || edgeY !== y) {
      ctx.save();
      ctx.translate(edgeX, edgeY);
      ctx.rotate(Math.atan2(y - edgeY, x - edgeX));
      circle(ctx, 0, 0, 13, "#10221d");
      polygon(ctx, "#f5dc9a", [[6, 0], [-4, -4], [-4, 4]]);
      ctx.restore();
    }
  }

}

const routes = {
  camp: [[[66, 570], [304, 476], [438, 391], [542, 370], [704, 404], [827, 364], [930, 265], [1057, 233]],
    [[433, 34], [501, 230], [542, 370], [589, 552], [676, 725]]],
  trail: [[[174, 879], [383, 778], [593, 687], [658, 603], [813, 488], [1066, 432], [1210, 327], [1350, 178]],
    [[658, 603], [799, 671], [926, 768], [1040, 803]]],
  station: [[[577, 708], [575, 144]], [[310, 550], [575, 550], [844, 539]], [[300, 212], [575, 212], [854, 216]]],
};

export function drawMap(canvas, game, expanded = false) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const margin = expanded ? 33 : 6;
  const scale = Math.min((width - 2 * margin) / game.area.width, (height - 2 * margin) / game.area.height);
  const offsetX = (width - game.area.width * scale) / 2;
  const offsetY = (height - game.area.height * scale) / 2;
  const plot = ([x, y]) => [offsetX + scale * x, offsetY + scale * y];
  ctx.fillStyle = "#0f201e";
  ctx.fillRect(0, 0, width, height);
  const interval = expanded ? 42 : 16;
  for (let x = 0; x < width; x += interval) line(ctx, "#203731", 1, [x, 0], [x, height]);
  for (let y = 0; y < height; y += interval) line(ctx, "#203731", 1, [0, y], [width, y]);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const route of game.area.routes ?? routes[game.areaId]) {
    line(ctx, "#486059", expanded ? 12 : 3.6, ...route.map(plot));
    if (expanded) line(ctx, "#779082", 2, ...route.map(plot));
  }
  const goal = objective(game).point;
  for (const landmark of game.area.landmarks) {
    if ((!["exit", "relay"].includes(landmark.kind) || landmark.needsRepair && !game.complete) || landmark === goal) continue;
    const [x, y] = plot([landmark.x, landmark.y]);
    const box = expanded ? 10 : 4;
    ctx.lineWidth = expanded ? 2 : 1;
    if (landmark.kind === "relay") {
      ctx.strokeStyle = "#7bcabf";
      ctx.beginPath();
      ctx.arc(x, y, box / 2, 0, TAU);
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#acc3b5";
      ctx.strokeRect(x - box / 2, y - box / 2, box, box);
    }
  }
  if (goal) {
    const [x, y] = plot([goal.x, goal.y]);
    const size = expanded ? 9 : 3.7;
    polygon(ctx, "#f6c582", [[x, y - size], [x + size, y], [x, y + size], [x - size, y]]);
  }
  const [playerX, playerY] = plot([game.player.x, game.player.y]);
  const radius = expanded ? 7 : 3.1;
  circle(ctx, playerX, playerY, radius + 1.5, "#182c27");
  circle(ctx, playerX, playerY, radius, "#9af3d6");
  if (expanded) {
    ctx.font = "bold 18px sans-serif";
    ctx.textAlign = "right";
    ctx.fillStyle = "#c6d7c6";
    ctx.fillText("北 ↑", width - 19, 30);
  }
}

export function makeScene(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const terrains = new Map();
  const camera = { x: FIRE.x, y: FIRE.y };
  const view = { width: 0, height: 0, ratio: 1 };
  let previousVisit;
  let zoom = 1;
  const resize = () => {
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight;
    view.ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(view.width * view.ratio);
    canvas.height = Math.round(view.height * view.ratio);
  };
  new ResizeObserver(resize).observe(canvas);
  return {
    reset() { previousVisit = null; resize(); },
    toWorld(x, y) {
      return { x: camera.x + (x - view.width / 2) / zoom, y: camera.y + (y - view.height / 2) / zoom };
    },
    draw(game, context, target) {
      const { width, height, ratio } = view;
      if (!width || !height) return;
      const scale = clamp(Math.min(width / 890, height / 648), width < 600 ? 0.76 : 0.70, 1.34);
      const area = game.area;
      zoom = scale;
      const halfWidth = width / scale / 2;
      const halfHeight = height / scale / 2;
      const targetX = halfWidth * 2 >= area.width ? area.width / 2 : clamp(game.player.x, halfWidth, area.width - halfWidth);
      let targetY = halfHeight * 2 >= area.height ? area.height / 2 : clamp(game.player.y, halfHeight, area.height - halfHeight);
      if (area.rooms) targetY = game.player.y + height * 0.07 / scale;
      const arrived = previousVisit !== game.visit;
      previousVisit = game.visit;
      camera.x += (targetX - camera.x) * (arrived ? 1 : 0.17);
      camera.y += (targetY - camera.y) * (arrived ? 1 : 0.17);
      if (terrains.get(game.areaId)?.area !== area) terrains.set(game.areaId, { area, image: drawTerrain(game.areaId, area) });
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = "#152b24";
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-camera.x, -camera.y);
      ctx.lineCap = "round";
      ctx.drawImage(terrains.get(game.areaId).image, 0, 0);
      for (const prop of area.props) drawProp(ctx, prop);
      if (game.areaId === "camp") drawFire(ctx, game);
      for (const point of area.landmarks) {
        if (point.needsRepair && !game.complete) continue;
        const opened = point.kind === "relay" ? game.waypoints.includes(game.areaId) : game.visit.opened.includes(point.id);
        drawLandmark(ctx, point, opened);
      }

      for (const [point, color, radius] of [
        [target, "#f5a88d", (target?.radius ?? 0) + 7],
        [context?.point, "#f7d394", context?.kind === "pickup" ? 13 : 29],
      ]) {
        if (!point) continue;
        ctx.beginPath();
        ctx.ellipse(point.x, point.y + 2, radius, radius * 0.62, 0, 0, TAU);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      for (const enemy of game.enemies) {
        if (!enemy.strike) continue;
        const { point, left, radius, windup } = enemy.strike;
        circle(ctx, point.x, point.y, radius, "#d66a5b57");
        circle(ctx, point.x, point.y, radius * clamp(1 - left / windup, 0, 1), "#da7c6565");
        ctx.strokeStyle = "#ffb1a3";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, TAU);
        ctx.stroke();
      }
      for (const item of game.pickups) {
        const bob = Math.sin(game.time * 6 + item.x) * 3;
        const color = item.item ? QUALITY[item.item.quality].color : "#ff947f";
        glow(ctx, item.x, item.y, 16, color + "66", color + "00");
        polygon(ctx, color, [[item.x, item.y - 8 + bob], [item.x + 5, item.y + bob], [item.x, item.y + 7 + bob], [item.x - 5, item.y + bob]]);
        if (item === context?.point || (distance(game.player, item) < 98 && item.item?.quality === "rare")) {
          ctx.textAlign = "center";
          ctx.font = "bold 15px sans-serif";
          ctx.lineWidth = 4;
          ctx.strokeStyle = "#142823";
          ctx.fillStyle = color;
          const label = item.item?.name ?? "急救剂";
          ctx.strokeText(label, item.x, item.y - 16);
          ctx.fillText(label, item.x, item.y - 16);
        }
      }
      if (game.drone) {
        const { x, y } = game.drone;
        ellipse(ctx, x, y + 3, 11, 7, "#183632");
        circle(ctx, x, y - 5, 8, "#6c5476");
        circle(ctx, x, y - 5, 4, game.role.color);
        line(ctx, "#e6ccd8", 2, [x - 13, y - 8], [x - 5, y - 8], [x + 5, y - 8], [x + 13, y - 8]);
      }
      const actors = [...game.enemies, game.player].sort((a, b) => a.y - b.y);
      for (const actor of actors) {
        if (actor === game.player) drawPlayer(ctx, game);
        else drawEnemy(ctx, actor);
      }
      for (const shot of game.bolts) {
        line(ctx, shot.color, shot.radius, [shot.x, shot.y], [shot.x - shot.direction.x * 17, shot.y - shot.direction.y * 17]);
        circle(ctx, shot.x, shot.y, shot.radius * 0.65, "#f8ffe3");
      }
      for (const fx of game.effects) {
        const progress = 1 - fx.remaining / fx.life;
        ctx.globalAlpha = 1 - progress;
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = fx.kind === "sweep" ? 7 : 2.5;
        ctx.beginPath();
        if (fx.kind === "number") {
          ctx.fillStyle = fx.color;
          ctx.textAlign = "center";
          ctx.font = "bold 21px sans-serif";
          ctx.fillText(fx.damage, fx.x, fx.y - 35 - progress * 28);
        } else if (fx.kind === "link") {
          ctx.moveTo(fx.x, fx.y);
          ctx.lineTo((fx.x + fx.endX) / 2 + 7, (fx.y + fx.endY) / 2 - 8);
          ctx.lineTo(fx.endX, fx.endY);
        } else if (fx.kind === "sweep") {
          ctx.arc(fx.x, fx.y, fx.radius * (0.67 + progress * 0.33), fx.angle - fx.spread, fx.angle + fx.spread);
        } else {
          ctx.arc(fx.x, fx.y, fx.radius * (0.3 + progress * 0.7), 0, TAU);
        }
        ctx.stroke();
      }
      ctx.restore();
      const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.29,
        width / 2, height / 2, Math.max(width, height) * 0.65);
      vignette.addColorStop(0, "#0b1c1900");
      vignette.addColorStop(1, "#091617b6");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
      drawNavigation(ctx, game, camera, width, height, scale);
    },
  };
}
