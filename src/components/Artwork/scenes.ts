import { GERMANY } from "./germany";
import type { Scene } from "./grain";

const { abs, ceil, cos, floor, hypot, max, min, PI, sin } = Math;
const TAU = PI * 2;

function grey(value: number) {
  const level = floor(max(0, min(1, value)) * 255);
  return `rgb(${level},${level},${level})`;
}

function random(a: number, b = 0) {
  const value = sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - floor(value);
}

function ease(from: number, to: number, value: number) {
  const t = max(0, min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

function disc(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
) {
  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.fill();
}

async function loadImage(name: string) {
  const image = new Image();
  image.src = `/artwork/${name}.webp`;
  await image.decode();
  return image;
}

/** A picture in the middle, or standing on the lower edge. */
async function still(name: string, onEdge = false): Promise<Scene> {
  const image = await loadImage(name);
  return (context, _seconds, { width, height }) => {
    const scale = onEdge
      ? min(width / image.width, (height * 1.2) / image.height)
      : min((width * 0.84) / image.width, (height * 0.84) / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    context.drawImage(image, -w / 2, onEdge ? height / 2 - h : -h / 2, w, h);
  };
}

/** hashed-gems: one gem turning into the next. */
async function gems(): Promise<Scene> {
  const frames = 10;
  const sheet = await loadImage("gems");
  const size = sheet.height / frames;
  return (context, seconds) => {
    const turn = (seconds * 1.8) % (2 * frames - 2);
    const at = turn < frames - 1 ? turn : 2 * frames - 2 - turn;
    const frame = min(frames - 2, floor(at));
    const w = 74;
    const h = (w * size) / sheet.width;
    for (const [index, alpha] of [
      [frame, 1],
      [frame + 1, at - frame],
    ]) {
      context.globalAlpha = alpha;
      context.drawImage(
        sheet,
        0,
        index * size,
        sheet.width,
        size,
        -w / 2,
        -h / 2,
        w,
        h,
      );
    }
  };
}

// ai11y: an interface, the context read out of it, and a plan drawn on top.
type Kind = "bar" | "list" | "field" | "action";
const ELEMENTS: [number, number, number, number, Kind][] = [
  [-44, -25, 88, 6, "bar"],
  [-44, -14, 24, 36, "list"],
  [-14, -14, 42, 8, "field"],
  [-14, -2, 42, 8, "field"],
  [-14, 13, 24, 9, "action"],
  [34, -14, 10, 36, "list"],
];
const PLAN = [2, 3, 4];

const ai11y: Scene = (context, seconds, { height }) => {
  const tall = height > 105;
  const scale = tall ? 0.79 : 0.62;
  const gap = tall ? 33 : 25;
  const time = seconds % 8;
  const fade = 1 - ease(7.5, 8, time);
  const sweep = -52 + 108 * ease(0, 2.2, time);

  const project = (u: number, v: number, layer: number) =>
    [
      (u * 0.82 - v * 0.62) * scale,
      (u * 0.2 + v * 0.46) * scale + (1 - layer) * gap,
    ] as const;
  const centre = (index: number, layer: number) => {
    const [x, y, w, h] = ELEMENTS[index];
    return project(x + w / 2, y + h / 2, layer);
  };
  const isRead = (index: number) => {
    const [x, , w] = ELEMENTS[index];
    return fade > 0 && x + w / 2 < sweep;
  };
  const onLayer = (layer: number, fill: string, draw: () => void) => {
    context.save();
    context.transform(
      0.82 * scale,
      0.2 * scale,
      -0.62 * scale,
      0.46 * scale,
      0,
      (1 - layer) * gap,
    );
    context.beginPath();
    context.roundRect(-50, -31, 100, 60, 3);
    context.fillStyle = fill;
    context.fill();
    draw();
    context.restore();
  };

  onLayer(0, "#000", () => {
    context.lineWidth = 1;
    context.strokeStyle = "#fff";
    context.stroke();
    ELEMENTS.forEach(([x, y, w, h, kind], index) => {
      context.fillStyle = grey(0.5);
      if (kind === "bar") {
        for (const [start, length] of [
          [0, 16],
          [64, 10],
          [78, 10],
        ]) {
          context.fillRect(x + start, y + 1, length, 3.4);
        }
        return;
      }
      if (kind === "list") {
        for (let row = 0; row < 6; row += 1) {
          const length = w * (0.6 + 0.4 * random(row, index));
          context.fillRect(x, y + row * 6.4, length, 2.4);
        }
        return;
      }

      const step = PLAN.indexOf(index) * 0.75;
      const done = ease(4.7 + step, 5.1 + step, time) * fade;
      context.beginPath();
      context.roundRect(x, y, w, h, 1.4);
      context.fillStyle = kind === "action" ? grey(0.55 + done * 0.45) : "#000";
      context.fill();
      context.stroke();
      if (kind === "field") {
        context.fillStyle = "#fff";
        context.fillRect(x + 2.5, y + 2.6, (w - 5) * done * 0.8, h - 5.2);
      }
    });
    if (abs(sweep) < 49) {
      context.fillStyle = "#fff";
      context.fillRect(sweep - 0.6, -33, 1.4, 64);
    }
  });

  context.lineWidth = 0.4;
  context.strokeStyle = grey(0.6);
  ELEMENTS.forEach((_, index) => {
    if (isRead(index)) {
      context.beginPath();
      context.moveTo(...centre(index, 0));
      context.lineTo(...centre(index, 1));
      context.stroke();
    }
  });

  onLayer(1, "rgba(0,0,0,0.8)", () => {
    context.lineWidth = 0.8;
    context.strokeStyle = grey(0.8);
    context.setLineDash([1.6, 1.8]);
    context.stroke();
    context.setLineDash([]);
    context.strokeStyle = "#fff";
    ELEMENTS.forEach(([x, y, w, h], index) => {
      if (isRead(index)) {
        context.strokeRect(x, y, w, h);
      }
    });
  });

  onLayer(2, "rgba(0,0,0,0.6)", () => {
    context.lineWidth = 0.8;
    context.strokeStyle = grey(0.8);
    context.setLineDash([0.9, 3]);
    context.stroke();
  });

  if (time < 2.3 || fade === 0) {
    return;
  }

  const route = [
    project(-44, -25, 2),
    ...PLAN.map((index) => centre(index, 2)),
  ];
  const travelled = ease(2.5, 4.4, time) * PLAN.length;
  context.strokeStyle = "#fff";
  context.fillStyle = "#fff";
  context.lineWidth = 0.9;
  context.beginPath();
  context.moveTo(...route[0]);
  for (let leg = 1; leg < route.length; leg += 1) {
    const part = min(1, travelled - leg + 1);
    if (part <= 0) {
      break;
    }
    const [x0, y0] = route[leg - 1];
    const [x1, y1] = route[leg];
    context.lineTo(x0 + (x1 - x0) * part, y0 + (y1 - y0) * part);
  }
  context.stroke();
  disc(context, ...route[0], 1.2);

  PLAN.forEach((index, order) => {
    const [x, y] = route[order + 1];
    if (travelled < order + 0.95) {
      return;
    }
    disc(context, x, y, 2.5);
    const drop = ease(4.5 + order * 0.75, 4.95 + order * 0.75, time);
    if (drop > 0) {
      const target = centre(index, 0);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + (target[0] - x) * drop, y + (target[1] - y) * drop);
      context.stroke();
    }
  });
};

/** market-ui: its receipt, as one long strip of folding paper. */
async function receipt(): Promise<Scene> {
  const original = await loadImage("receipt");
  // Hundreds of slices are cut from this every frame, which is only fast
  // from a canvas in memory that already has the right width.
  const image = document.createElement("canvas");
  const fitTo = (width: number) => {
    if (image.width !== width) {
      image.width = width;
      image.height = Math.round((original.height / original.width) * width);
      image
        .getContext("2d", { willReadFrequently: true })
        ?.drawImage(original, 0, 0, image.width, image.height);
    }
  };
  const step = 0.8;
  return (context, seconds, { width, height }) => {
    const paper = height > 105 ? 66 : max(64, min(width * 0.5, 120));
    fitTo(Math.round(paper * context.getTransform().a));
    context.imageSmoothingEnabled = false;
    const scale = image.width / paper;
    const strips: { y: number; z: number; angle: number; at: number }[] = [];
    let y = -height / 2 - 26;
    let z = -14;
    for (let at = 0; y + z * 0.3 < height / 2 + 22 && at < 700; at += step) {
      const angle =
        1.32 * sin(at * 0.072 - seconds * 0.16) +
        0.22 * sin(at * 0.19 + seconds * 0.23);
      y += cos(angle) * step;
      z += sin(angle) * step;
      strips.push({ y, z, angle, at });
    }

    // The folds furthest away first, so nearer ones cover them.
    strips.sort((a, b) => a.z - b.z);
    context.transform(1, -0.1, 0, 1, 0, 0);
    for (const strip of strips) {
      const facing = cos(strip.angle) + sin(strip.angle) * 0.3;
      const top = strip.y + strip.z * 0.3;
      const left = -paper / 2 + strip.z * 0.16 + top * 0.1;
      const thickness = abs(facing) * step + 0.4;
      if (facing <= 0) {
        context.fillStyle = grey(0.16);
        context.fillRect(left, top, paper, thickness);
        continue;
      }
      const source = ((strip.at + seconds * 2.2) * scale) % (image.height - 2);
      context.drawImage(
        image,
        0,
        source,
        image.width,
        max(1, step * scale),
        left,
        top,
        paper,
        thickness,
      );
      const light = 0.3 + 0.78 * max(0, cos(strip.angle - 0.35)) ** 1.3;
      context.fillStyle = `rgba(0,0,0,${1 - min(1, light)})`;
      context.fillRect(left, top, paper, thickness);
    }
  };
}

// fxhash: its numbers, built from small generative tiles. 5 by 7 letters.
const GLYPHS: Record<string, string> = {
  "0": "01110100011001110101110011000101110",
  "1": "00100011000010000100001000010001110",
  "2": "01110100010000100010001000100011111",
  "5": "11111100001111000001000011000101110",
  M: "10001110111010110101100011000110001",
  $: "00100011111010001110001011111000100",
  k: "10000100001001010100110001010010010",
  "+": "00000001000010011111001000010000000",
};
const NUMBERS: [text: string, scale: number][][] = [
  [["2M", 2]],
  [
    ["25", 2],
    ["k+", 2],
  ],
  [
    ["$100", 1],
    ["M+", 2],
  ],
];

function numberMask(
  index: number,
  oneLine: boolean,
  columns: number,
  rows: number,
) {
  const number = NUMBERS[index % NUMBERS.length];
  const lines: [string, number][] =
    oneLine && number.length > 1
      ? [[number.map(([text]) => text).join(""), 1]]
      : number;
  const mask = new Uint8Array(columns * rows);
  const total = lines.reduce((sum, [, scale]) => sum + 7 * scale + 2, -2);
  let top = (rows - total) >> 1;
  for (const [text, scale] of lines) {
    const left = (columns - (text.length * 6 - 1) * scale) >> 1;
    for (let y = 0; y < 7 * scale; y += 1) {
      for (let x = 0; x < text.length * 6 * scale; x += 1) {
        const column = floor(x / scale);
        const bit = floor(y / scale) * 5 + (column % 6);
        const filled =
          column % 6 < 5 && GLYPHS[text[floor(column / 6)]][bit] === "1";
        const tileX = left + x;
        const tileY = top + y;
        if (
          filled &&
          tileX >= 0 &&
          tileX < columns &&
          tileY >= 0 &&
          tileY < rows
        ) {
          mask[tileY * columns + tileX] = 1;
        }
      }
    }
    top += 7 * scale + 2;
  }
  return mask;
}

function tile(
  context: CanvasRenderingContext2D,
  pattern: number,
  half: number,
) {
  context.fillStyle = "#fff";
  context.fillRect(-half, -half, half * 2, half * 2);
  context.fillStyle = "#000";
  context.strokeStyle = "#000";
  context.lineWidth = half * 0.38;
  context.beginPath();
  if (pattern === 0) {
    context.arc(-half, -half, half, 0, PI / 2);
    context.moveTo(0, half);
    context.arc(half, half, half, PI, PI * 1.5);
    context.stroke();
  } else if (pattern === 1) {
    disc(context, 0, 0, half * 0.5);
  } else if (pattern === 2) {
    context.moveTo(-half, half);
    context.lineTo(half, half);
    context.lineTo(half, -half);
    context.fill();
  } else if (pattern === 3) {
    context.moveTo(0, -half * 0.8);
    context.lineTo(half * 0.8, 0);
    context.lineTo(0, half * 0.8);
    context.lineTo(-half * 0.8, 0);
    context.fill();
  } else if (pattern === 4) {
    context.moveTo(-half, 0);
    context.lineTo(half, 0);
    context.stroke();
  }
}

const fxhash: Scene = (context, seconds, { width, height }) => {
  const landscape = width > height;
  const size = landscape ? 100 / 24 : width / 26;
  const columns = ceil(width / size / 2) * 2;
  const rows = ceil(height / size / 2) * 2;
  const turn = floor(seconds / 4.2);
  const progress = (seconds % 4.2) / 0.9;
  const before = numberMask(turn + 2, landscape, columns, rows);
  const after = numberMask(turn, landscape, columns, rows);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const chance = random(column + 3, row + 7);
      const delay = (column / columns + row / rows) * 0.3 + chance * 0.3;
      const flip = max(0, min(1, progress * 1.6 - delay));
      const filled = (flip > 0.5 ? after : before)[row * columns + column];
      context.save();
      context.translate(
        (column - columns / 2 + 0.5) * size,
        (row - rows / 2 + 0.5) * size,
      );
      if (filled) {
        const change = floor(seconds * 0.35 + chance * 9);
        context.scale(max(0.05, abs(cos(flip * PI))), 1);
        context.rotate((floor(random(column, row + change) * 4) * PI) / 2);
        const pattern = floor(random(column * 1.7 + change, row * 2.3) * 6);
        tile(context, pattern, size / 2 - 0.16);
      }
      context.restore();
    }
  }
};

// Studio NAND: trains on the German rail network, after Peak Spotting.
type Place = [x: number, y: number];
const CITIES: Record<string, [longitude: number, latitude: number]> = {
  A: [10.89, 48.36],
  B: [13.37, 52.52],
  BI: [8.53, 52.03],
  BS: [7.62, 47.6],
  D: [6.79, 51.22],
  DD: [13.73, 51.04],
  DO: [7.46, 51.52],
  EF: [11.04, 50.97],
  F: [8.66, 50.11],
  FD: [9.68, 50.55],
  FR: [7.84, 47.99],
  G: [9.93, 51.54],
  H: [9.74, 52.38],
  HAL: [11.99, 51.48],
  HB: [8.81, 53.08],
  HH: [10, 53.55],
  HRO: [12.13, 54.08],
  K: [6.96, 50.94],
  KA: [8.4, 48.99],
  KI: [10.13, 54.31],
  KO: [7.59, 50.35],
  KS: [9.45, 51.31],
  L: [12.38, 51.34],
  M: [11.56, 48.14],
  MA: [8.47, 49.48],
  MD: [11.63, 52.13],
  MS: [7.63, 51.96],
  N: [11.08, 49.45],
  OS: [8.06, 52.27],
  PA: [13.4, 48.57],
  R: [12.1, 49.01],
  S: [9.18, 48.78],
  SB: [7.05, 49.26],
  SN: [11.42, 53.4],
  UL: [9.98, 48.4],
  W: [9.94, 49.8],
  WOB: [10.79, 52.43],
};
const HUBS = new Set(["B", "F", "HH", "K", "M"]);

function locate(city: string): Place {
  const [longitude, latitude] = CITIES[city];
  return [(longitude - 10.4) * 6.266, (51.1 - latitude) * 10];
}

const ROUTES = [
  "KI HH H G KS FD F MA S UL A M",
  "HH H G KS FD W N M",
  "B WOB H BI DO D K",
  "HH SN B HAL EF N M",
  "DO K F MA KA FR BS",
  "HH HB OS MS DO D K KO F",
  "F FD EF L DD",
  "HRO B L",
  "W N R PA",
  "SB MA S",
  "H MD HAL L DD",
].map((route) => {
  const stops = route.split(" ").map(locate);
  const distances = [0];
  for (let index = 1; index < stops.length; index += 1) {
    const [x0, y0] = stops[index - 1];
    const [x1, y1] = stops[index];
    distances.push(distances[index - 1] + hypot(x1 - x0, y1 - y0));
  }
  return { stops, distances, length: distances[distances.length - 1] };
});

function along(
  { stops, distances, length }: (typeof ROUTES)[number],
  at: number,
): Place {
  const distance = max(0, min(length, at));
  let leg = 1;
  while (leg < distances.length - 1 && distances[leg] < distance) {
    leg += 1;
  }
  const part =
    (distance - distances[leg - 1]) / (distances[leg] - distances[leg - 1]);
  const [x0, y0] = stops[leg - 1];
  const [x1, y1] = stops[leg];
  return [x0 + (x1 - x0) * part, y0 + (y1 - y0) * part];
}

function line(
  context: CanvasRenderingContext2D,
  points: Place[],
  width: number,
  color: string,
) {
  context.lineWidth = width;
  context.strokeStyle = color;
  context.beginPath();
  for (const point of points) {
    context.lineTo(...point);
  }
  context.stroke();
}

const trains: Scene = (context, seconds, { height }) => {
  const scale = height > 105 ? 1.32 : 1.06;
  context.translate(0, -5);
  context.scale(scale, scale);
  context.lineJoin = "round";
  context.lineCap = "round";

  context.beginPath();
  for (const ring of GERMANY) {
    for (let index = 0; index < ring.length; index += 2) {
      if (index === 0) {
        context.moveTo(ring[0], ring[1]);
      } else {
        context.lineTo(ring[index], ring[index + 1]);
      }
    }
    context.closePath();
  }
  context.fillStyle = grey(0.045);
  context.fill();
  context.lineWidth = 0.7;
  context.strokeStyle = "#fff";
  context.stroke();

  for (const route of ROUTES) {
    line(context, route.stops, 0.45, grey(0.66));
  }

  ROUTES.forEach((route, number) => {
    const perDirection = ceil(route.length / 30);
    for (let train = 0; train < perDirection * 2; train += 1) {
      const load = random(number + 2, train * 3 + 1);
      const size = 2.6 + load * 2.2;
      const span = route.length + size;
      const start =
        random(number, train) * 9 + ((train >> 1) * span) / perDirection;
      const speed = 3.4 + random(train, number) * 1.4;
      const head = (start + seconds * speed) % span;
      const points = Array.from({ length: 7 }, (_, part) => {
        const at = head - (size * part) / 6;
        return along(route, train % 2 ? route.length - at : at);
      });
      const width = 0.85 + load * load * 1.25;
      line(context, points, width + 1.1, "#000");
      line(context, points, width, "#fff");
    }
  });

  for (const city of Object.keys(CITIES)) {
    const [x, y] = locate(city);
    const radius = HUBS.has(city) ? 1.25 : 0.55;
    context.fillStyle = "#000";
    disc(context, x, y, radius + 0.55);
    context.fillStyle = "#fff";
    disc(context, x, y, radius);
  }
};

/** ART+COM: mirrors on wires, and the light they throw on the floor. */
const mirrors: Scene = (context, seconds, { width, height }) => {
  const tall = height > 105;
  const floorY = tall ? 34 : 30;
  const spread = max(1, min(2, width / 125));
  const radius = 9.2;
  const discs = Array.from({ length: 5 }, (_, index) => {
    const phase = seconds * 0.55 - index * 0.62;
    return {
      x: (index - 2) * 18.5 * spread,
      y: (tall ? -20 : -17) + sin(phase) * (tall ? 17 : 12),
      tilt: sin(phase + 0.9) * 0.55,
      depth: 0.3 + 0.18 * cos(phase * 1.3 + 0.4),
    };
  });
  const ellipse = (x: number, y: number, a: number, b: number, tilt = 0) => {
    context.beginPath();
    context.ellipse(x, y, a, b, tilt, 0, TAU);
    context.fill();
  };

  const pool = context.createRadialGradient(0, 0, 4, 0, 0, 47);
  pool.addColorStop(0, grey(0.44));
  pool.addColorStop(0.8, grey(0.26));
  pool.addColorStop(1, grey(0));
  context.save();
  context.translate(0, floorY);
  context.scale(1.1 * spread, 0.24);
  context.fillStyle = pool;
  disc(context, 0, 0, 47);
  context.restore();

  context.fillStyle = "#000";
  for (const { x, tilt } of discs) {
    ellipse(x * 0.9, floorY + 1, 10 * max(0.4, cos(tilt)), 2.4);
  }
  context.globalCompositeOperation = "lighter";
  context.fillStyle = grey(0.45);
  for (const { x, tilt, depth } of discs) {
    ellipse(x * 0.8 + tilt * 42, floorY + 2 - tilt * 4, 11, 3.4 + depth * 2);
  }
  context.globalCompositeOperation = "source-over";

  for (const { x, y, tilt, depth } of discs) {
    const dx = cos(tilt) * radius;
    const dy = sin(tilt) * radius;
    const thickness = radius * depth;
    context.strokeStyle = grey(0.62);
    context.lineWidth = 0.34;
    for (const side of [-0.8, 0.8]) {
      context.beginPath();
      context.moveTo(x + side * radius * 0.9, -height / 2);
      context.lineTo(x + dx * side, y + dy * side);
      context.stroke();
    }

    const glint = 0.5 + tilt * 0.7;
    const shine = context.createLinearGradient(
      x - dx,
      y - dy - thickness,
      x + dx,
      y + dy + thickness,
    );
    shine.addColorStop(0, grey(0.16));
    shine.addColorStop(max(0, glint - 0.24), grey(0.5));
    shine.addColorStop(max(0, min(1, glint)), grey(1));
    shine.addColorStop(min(1, glint + 0.2), grey(0.95));
    shine.addColorStop(1, grey(0.3));
    context.fillStyle = shine;
    ellipse(x, y, radius, thickness, tilt);
    context.strokeStyle = "#fff";
    context.lineWidth = 0.7;
    context.stroke();
  }
};

export interface ArtworkEntry {
  /** The link on the page that this picture belongs to. */
  link: string;
  load: () => Promise<Scene>;
  /** Solid pictures need to stay further back than line drawings. */
  solid?: boolean;
}

export const ARTWORKS: ArtworkEntry[] = [
  { link: "ai11y.m3000.io", load: async () => ai11y },
  { link: "market.m3000.io", load: receipt, solid: true },
  { link: "gems.m3000.io", load: gems, solid: true },
  { link: "jobnest.m3000.io", load: () => still("jobnest"), solid: true },
  { link: "maerzhase/whitehash", load: () => still("whitehash"), solid: true },
  { link: "fxhash.xyz", load: async () => fxhash },
  { link: "nand.io", load: async () => trains },
  { link: "artcom.de", load: async () => mirrors },
  { link: "mailto:", load: () => still("cat", true), solid: true },
];
