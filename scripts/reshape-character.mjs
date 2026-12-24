// Gives the character a jawline, a confident smile, sharp
// eyes, off-white skin and face marks, and removes the ears. The skeleton is untouched, so every animation
// still works. The source file is only read. Needs ffmpeg on the PATH.
//
//   node scripts/reshape-character.mjs character_final.glb character_enhanced.glb
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const [src, out] = process.argv.slice(2);
const file = Buffer.from(fs.readFileSync(src));
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
let bin = Buffer.from(file.subarray(28 + jsonLength));

const view = (index, sparse, size) => {
  if (sparse) {
    const v = gltf.bufferViews[sparse.bufferView];
    const Type = { 5123: Uint16Array, 5125: Uint32Array }[sparse.componentType] ?? Float32Array;
    return new Type(bin.buffer, bin.byteOffset + (v.byteOffset ?? 0) + (sparse.byteOffset ?? 0), gltf.accessors[index].sparse.count * size);
  }
  const a = gltf.accessors[index];
  const v = gltf.bufferViews[a.bufferView];
  if (v.byteStride && a.componentType === 5126 && v.byteStride !== 12) throw new Error("interleaved data");
  const at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
  return new Type(bin.buffer, at, a.count * n);
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, centre, width) => Math.exp(-(((x - centre) / width) ** 2));

/** Moves the points of a mesh with fn([x, y, z]) and turns its normals along. */
const deform = (nodeName, fn, turn = 1) => {
  const node = gltf.nodes.find((n) => n.name === nodeName);
  for (const prim of gltf.meshes[node.mesh].primitives) {
    const p = view(prim.attributes.POSITION);
    const normal = view(prim.attributes.NORMAL);
    const index = view(prim.indices);
    const ids = new Map();
    const weld = Array.from({ length: p.length / 3 }, (_, i) => {
      const key = [0, 1, 2].map((k) => p[i * 3 + k].toFixed(4)).join();
      if (!ids.has(key)) ids.set(key, ids.size);
      return ids.get(key);
    });
    const smoothNormals = () => {
      const s = new Float64Array(ids.size * 3);
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [index[i], index[i + 1], index[i + 2]].map((v) => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]);
        const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        for (let c2 = 0; c2 < 3; c2++) for (let k = 0; k < 3; k++) s[weld[index[i + c2]] * 3 + k] += n[k];
      }
      return s;
    };
    const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
    // Blink shapes are stored as offsets: work out where each lid point ends up,
    // move that spot the same way, and store the new offset
    for (const target of prim.targets ?? []) {
      const a = gltf.accessors[target.POSITION];
      if (!a.sparse) continue;
      const at = view(target.POSITION, a.sparse.indices, 1);
      const offset = view(target.POSITION, a.sparse.values, 3);
      at.forEach((v, i) => {
        const open = [...p.subarray(v * 3, v * 3 + 3)];
        const from = fn(open), to = fn(open.map((x, k) => x + offset[i * 3 + k]));
        const shut = smooth(0.03, 0.1, -offset[i * 3 + 1]); // closes fully, over the eyeball
        to[1] -= 0.025 * shut;
        to[2] += 0.03 * shut;
        offset.set(to.map((x, k) => x - from[k]), i * 3);
      });
      a.min = [0, 1, 2].map((k) => Math.min(0, ...offset.filter((_, i) => i % 3 === k)));
      a.max = [0, 1, 2].map((k) => Math.max(0, ...offset.filter((_, i) => i % 3 === k)));
    }
    const before = smoothNormals();
    for (let i = 0; i < p.length; i += 3) p.set(fn([p[i], p[i + 1], p[i + 2]]), i);
    const after = smoothNormals();
    weld.forEach((w, i) => {
      const a = unit([...before.subarray(w * 3, w * 3 + 3)]), b = unit([...after.subarray(w * 3, w * 3 + 3)]);
      const moved = [0, 1, 2].map((k) => normal[i * 3 + k] + (b[k] - a[k]) * turn);
      normal.set(unit(moved), i * 3);
    });
    const accessor = gltf.accessors[prim.attributes.POSITION];
    accessor.min = [0, 1, 2].map((k) => Math.min(...p.filter((_, i) => i % 3 === k)));
    accessor.max = [0, 1, 2].map((k) => Math.max(...p.filter((_, i) => i % 3 === k)));
  }
};

// ---- the grin --------------------------------------------------------------
const FACE = "Plane.003";
const LEFT = { x: -0.5, y: 12.62 }; // corner of the mouth on the calm side
const RIGHT = { x: 0.53, y: 12.665 }; // raised corner
const smile = (x, sag) => {
  const t = Math.min(1, Math.max(0, (x - LEFT.x) / (RIGHT.x - LEFT.x)));
  return LEFT.y + (RIGHT.y - LEFT.y) * t ** 1.35 - sag * Math.pow(4 * t * (1 - t), 0.8);
};
const UPPER = 0.025, LOWER = 0.185, TEETH_LINE = 0.125;

const openEdges = () => { // edge points of every hole in the face mesh
  const prim = gltf.meshes[gltf.nodes.find((n) => n.name === FACE).mesh].primitives[0];
  const p = view(prim.attributes.POSITION), index = view(prim.indices);
  const key = (v) => [0, 1, 2].map((k) => p[v * 3 + k].toFixed(4)).join();
  const edges = new Map();
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const e = [key(index[i + k]), key(index[i + ((k + 1) % 3)])].sort().join("|");
    edges.set(e, (edges.get(e) ?? 0) + 1);
  }
  const points = new Set([...edges].filter(([, n]) => n === 1).flatMap(([e]) => e.split("|")));
  return [...points].map((s) => s.split(",").map(Number)).filter(([, , z]) => z > 0.5);
};
/** Redraws a hole in the face: corners from/to, and upper/lower outlines y(x). */
const reshapeHole = (ring, from, to, upper, lower, reach) => {
  const first = ring.reduce((a, b) => (b[0] < a[0] ? b : a)), last = ring.reduce((a, b) => (b[0] > a[0] ? b : a));
  const moves = ring.map(([x, y, z]) => {
    const t = (x - first[0]) / (last[0] - first[0]);
    const isUpper = y > first[1] + (last[1] - first[1]) * t;
    const nx = from + (to - from) * t;
    const ny = (isUpper ? upper : lower)(nx);
    // The face curves back towards the cheeks and forward towards the nose
    const nz = z - 0.42 * (nx * nx - x * x) + (reach > 0.03 ? 0.22 * (ny - y) : 0);
    return { x, y, d: [nx - x, ny - y, nz - z] };
  });
  return ([x, y, z]) => {
    if (z < 0.2) return [0, 0, 0];
    let sum = 0, near = Infinity;
    const d = [0, 0, 0];
    for (const m of moves) {
      const r2 = (x - m.x) ** 2 + (y - m.y) ** 2;
      const w = 1 / (r2 + 1e-6) ** 2;
      near = Math.min(near, r2);
      sum += w;
      for (let k = 0; k < 3; k++) d[k] += m.d[k] * w;
    }
    const fade = Math.exp(-near / reach) * smooth(0.2, 0.5, z);
    return d.map((v) => (v / sum) * fade);
  };
};
const holes = openEdges();
const mouthPull = reshapeHole(
  holes.filter(([x, y]) => Math.abs(x) < 0.6 && y > 12.3 && y < 12.9),
  LEFT.x, RIGHT.x, (x) => smile(x, UPPER), (x) => smile(x, LOWER), 0.05
);

// ---- the eyes: a heavy, almost flat upper lid and sharp corners -------------
const INNER = { x: 0.2, y: 13.19 }, OUTER = { x: 0.72, y: 13.3 };
const UPPER_LID = [0.065, 0.8], LOWER_LID = [-0.1, 1];
const eyeLine = (x, curve, peak) => {
  const t = Math.min(1, Math.max(0, (Math.abs(x) - INNER.x) / (OUTER.x - INNER.x)));
  const arc = Math.pow(t, peak);
  return INNER.y + (OUTER.y - INNER.y) * t + curve * Math.pow(4 * arc * (1 - arc), 0.8);
};
const eyePull = [-1, 1].map((side) => reshapeHole(
  holes.filter(([x, y]) => x * side > 0.1 && Math.abs(x) < 0.75 && y > 13.05 && y < 13.42),
  side < 0 ? -OUTER.x : INNER.x, side < 0 ? -INNER.x : OUTER.x,
  (x) => eyeLine(x, ...UPPER_LID), (x) => eyeLine(x, ...LOWER_LID), 0.012
));

// ---- the jaw ---------------------------------------------------------------
const jaw = ([x, y, z]) => {
  const side = Math.abs(x);
  const front = smooth(-0.6, 0.3, z);
  // Lean cheeks running down to a narrow chin
  let nx = x * (1 - (0.1 * smooth(13.15, 12.6, y) + 0.16 * smooth(12.65, 12.1, y)) * (0.55 + 0.45 * front));
  // A soft corner where the jaw turns towards the ear
  nx += Math.sign(x) * 0.035 * bump(y, 12.5, 0.16) * bump(z, 0.1, 0.35) * smooth(0.5, 0.8, side);
  const edge = 12.36 - 0.36 * smooth(-0.35, 0.75, z);
  const below = edge - y, SOFT = 0.09;
  const ny = y + 0.5 * SOFT * Math.log1p(Math.exp(below / SOFT));
  const chin = (1 - smooth(0.16, 0.46, side)) * bump(y, 12.08, 0.2) * smooth(0.2, 0.65, z);
  return [nx, ny - 0.1 * chin, z + 0.07 * chin];
};
/** A small, slim nose. */
const nose = ([x, y, z]) => {
  const w = (1 - smooth(0.14, 0.23, Math.abs(x))) * smooth(12.72, 12.84, y) * smooth(13.2, 13.0, y) * smooth(0.85, 0.95, z);
  const flat = 0.955;
  return [x * (1 - 0.32 * w), y + (12.9 - y) * 0.36 * w, z > flat ? flat + (z - flat) * (1 - 0.5 * w) : z];
};
const face = (v) => {
  const n = nose(v), m = mouthPull(v), e = eyePull[v[0] < 0 ? 0 : 1](v);
  return jaw(n.map((a, k) => a + m[k] + e[k]));
};

// ---- pictures: repaint parts of a texture by where they sit on the model -----
const repainted = [];
const run = (args, input) => execFileSync("ffmpeg", ["-v", "error", ...args], { input, maxBuffer: 1 << 28 });
const openPicture = (nodeName, scale = 1) => {
  const prim = gltf.meshes[gltf.nodes.find((n) => n.name === nodeName).mesh].primitives[0];
  const texture = gltf.textures[gltf.materials[prim.material].pbrMetallicRoughness.baseColorTexture.index];
  const image = gltf.images[texture.extensions?.EXT_texture_webp?.source ?? texture.source];
  const v = gltf.bufferViews[image.bufferView];
  const ppm = run(["-i", "pipe:0", "-vf", `scale=iw*${scale}:ih*${scale}:flags=lanczos`, "-f", "image2pipe", "-c:v", "ppm", "-pix_fmt", "rgb24", "pipe:1"], bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
  const [, w, h] = ppm.subarray(0, 40).toString("latin1").match(/^P6\s+(\d+)\s+(\d+)\s+255\s/).map(Number);
  const pixels = ppm.subarray(ppm.length - w * h * 3);
  const p = view(prim.attributes.POSITION), uv = view(prim.attributes.TEXCOORD_0), index = view(prim.indices);
  /** Calls fn(pixel, position) for each pixel on the front of the mesh. */
  const each = (move, fn, back = 0.3) => {
    const spots = Array.from({ length: p.length / 3 }, (_, i) => move([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]));
    for (let i = 0; i < index.length; i += 3) {
      const t = [index[i], index[i + 1], index[i + 2]];
      if (t.some((a) => p[a * 3 + 2] < back)) continue;
      const [a, b, c] = t.map((n) => [uv[n * 2] * w, uv[n * 2 + 1] * h]);
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (!area) continue;
      for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++)
        for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
          const f = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area;
          const g = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
          if (f < -0.01 || g < -0.01 || f + g > 1.01) continue;
          fn(y * w + x, [0, 1, 2].map((k) => spots[t[0]][k] * (1 - f - g) + spots[t[1]][k] * f + spots[t[2]][k] * g));
        }
    }
  };
  const save = () => repainted.push({ image, bytes: run(["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${w}x${h}`, "-i", "pipe:0", "-c:v", "png", "-f", "image2pipe", "pipe:1"], pixels) });
  return { w, h, pixels, each, save };
};
const blend = (pixels, i, colour, amount) => {
  for (let k = 0; k < 3; k++) pixels[i * 3 + k] = Math.round(pixels[i * 3 + k] * (1 - amount) + colour[k] * amount);
};
// One even off-white tone for face, neck and hands
const SKIN = [252, 218, 184];
/** Repaints skin in one tone; keep = how much of the old light and dark stays. */
const evenSkin = (pixels, keep, flat, usual) => {
  for (let i = 0; i < pixels.length / 3; i++) {
    const old = flat?.[i] ? 1 : Math.min(1.1, pixels[i * 3 + 1] / usual);
    const shade = Math.min(1, 1 - keep * (1 - old));
    for (let k = 0; k < 3; k++) pixels[i * 3 + k] = Math.min(255, Math.round(SKIN[k] * shade ** (1 + k * 0.25)));
  }
};

// The marks, traced from the picture in its own pixels: [x, y] on the left half
const MARKS = [
  // cheek and jaw
  [[122, 512], [138, 535], [144, 565], [160, 588], [175, 596], [196, 588], [224, 622], [195, 608], [176, 617], [161, 614], [167, 650], [192, 730], [217, 800], [237, 853], [300, 913], [356, 963], [421, 933], [446, 1000], [461, 1066], [400, 982], [358, 1005], [290, 947], [204, 867], [184, 780], [149, 690], [117, 625], [134, 595], [124, 560]],
  // chin
  [[446, 968], [471, 967], [477, 1057], [458, 1010]],
  // nose bridge
  [[345, 574], [395, 553], [440, 500], [490, 478], [490, 510], [452, 524], [412, 561]],
  // forehead
  [[427, 50], [390, 110], [380, 206], [415, 176], [440, 181], [457, 238], [465, 160], [443, 104], [450, 140], [413, 157], [408, 110]],
  [[490, 56], [472, 96], [490, 146]],
].map((shape) => shape.map(([x, y]) => [(490 - x) * 0.00202, 13.258 - (y - 425) * 0.00187]));
/** How far a point is outside a shape (negative inside). */
const outside = (shape, x, y) => {
  let inside = false, best = Infinity;
  shape.forEach(([ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const dx = bx - ax, dy = by - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  });
  return inside ? -best : best;
};
{
  const { w, h, pixels, each, save } = openPicture(FACE, 2); // larger, for crisp marks
  const flat = new Uint8Array(w * h);
  each((v) => v, (i, [x, y]) => { // shadow of the old eyebrows
    const side = Math.abs(x), old = 13.61 + 0.075 * ((side - 0.13) / 0.61);
    if (side > 0.07 && side < 0.82 && Math.abs(y - old) < 0.13) flat[i] = 1;
  });
  each(face, (i, [x, y]) => { // red rim of the old eye sockets
    if (Math.hypot((Math.abs(x) - 0.46) / 0.4, (y - 13.255) / 0.2) < 1) flat[i] = 1;
  });
  const scalp = new Float32Array(w * h); // stays dark under the hair
  each((v) => v, (i, [, y]) => {
    if (y > 12.9 && !flat[i]) scalp[i] = smooth(60, 25, pixels[i * 3 + 1]);
  }, -9);
  evenSkin(pixels, 0.12, flat, 150);
  scalp.forEach((amount, i) => { if (amount) blend(pixels, i, [12, 9, 9], amount); });
  each(face, (i, [x, y]) => {
    let d = Infinity;
    for (const shape of MARKS) d = Math.min(d, outside(shape, Math.abs(x), y));
    blend(pixels, i, [30, 24, 28], 1 - smooth(-0.002, 0.006, d));
  });
  // A dark line along the upper lid, thicker towards the outside
  each(face, (i, [x, y]) => {
    const side = Math.abs(x);
    if (side < INNER.x - 0.02 || side > OUTER.x + 0.04) return;
    const above = y - eyeLine(x, ...UPPER_LID);
    const thick = 0.018 + 0.02 * smooth(INNER.x, 0.62, side);
    const ends = smooth(INNER.x, 0.27, side) * smooth(OUTER.x + 0.02, 0.68, side);
    if (above > -0.02) blend(pixels, i, [22, 11, 9], ends * (1 - smooth(thick * 0.6, thick * 1.3, above)));
  });
  save();
}
{
  // Small brown-red irises that touch the heavy upper lid
  const { pixels, each, save } = openPicture("EYEs.001");
  const white = [226, 222, 224];
  for (let i = 0; i < pixels.length / 3; i++) blend(pixels, i, white, 1);
  each((v) => v, (i, [x, y]) => {
    const d = Math.hypot(Math.abs(x) - 0.45, y - 13.258);
    blend(pixels, i, [120, 104, 108], 0.55 * smooth(-0.07, 0, y - eyeLine(x, ...UPPER_LID)));
    blend(pixels, i, [30, 10, 10], 1 - smooth(0.078, 0.086, d));
    blend(pixels, i, [96, 44, 40], 1 - smooth(0.063, 0.071, d));
    blend(pixels, i, [14, 5, 6], 1 - smooth(0.028, 0.034, d));
  });
  save();
}

{
  const { pixels, save } = openPicture("Hand");
  evenSkin(pixels, 0.35, null, 150);
  save();
}

deform(FACE, face, 0.7);
// Eyebrows: slim, low at the nose, rising and levelling off
deform("Eyebrow", ([x, y, z]) => {
  const t = Math.min(1, Math.max(0, (Math.abs(x) - 0.13) / 0.61));
  const height = (y - (13.61 + 0.075 * t)) / 0.07;
  const nx = 0.17 + 0.57 * t;
  return [Math.sign(x) * nx, 13.455 + 0.135 * Math.sin(Math.min(1, t * 1.2) * Math.PI / 2) + height * (0.036 - 0.026 * t ** 1.5), z - 0.42 * (nx * nx - x * x)];
});
deform("Teeth.001", ([x, y, z]) => {
  const middle = smile(x, TEETH_LINE);
  return [x, middle + (y - 12.59) * 0.8, z - 0.02];
});

const ears = gltf.nodes.find((n) => n.name === "Ear.001");
delete ears.mesh;
delete ears.skin;

for (const { image, bytes } of repainted) {
  image.mimeType = "image/png";
  image.bufferView = gltf.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: bytes.length }) - 1;
  bin = Buffer.concat([bin, bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
}
gltf.buffers[0].byteLength = bin.length;

let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(20), binHead = Buffer.alloc(8);
head.write("glTF"); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + bin.length, 8);
head.writeUInt32LE(json.length, 12); head.write("JSON", 16);
binHead.writeUInt32LE(bin.length, 0); binHead.write("BIN\0", 4);
fs.writeFileSync(out, Buffer.concat([head, json, binHead, bin]));
console.log(`wrote ${out}`);
