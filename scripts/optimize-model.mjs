// Makes a small web version of the landing character. The source .glb is only read.
//
//   node scripts/optimize-model.mjs character_final.glb public/models/character-web.enc
//
// Needs ffmpeg on the PATH. Uses meshoptimizer, which @types/three installs.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const [src, out] = process.argv.slice(2);
const HAIR_RATIO = Number(process.env.HAIR_RATIO ?? 0.35);
const UNUSED_CLIPS = ["angry", "key3", "key4"];
const PASSWORD = "MyCharacter12"; // same value as in Character/utils/character.ts

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const file = fs.readFileSync(src);
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
const bin = file.subarray(28 + jsonLength);

const TYPES = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array,
  5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
};
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const FLOAT = 5126, UBYTE = 5121, USHORT = 5123, UINT = 5125;

const read = (index) => {
  const a = gltf.accessors[index];
  const Type = TYPES[a.componentType];
  const n = SIZE[a.type];
  const result = new Type(a.count * n);
  const fill = (view, offset, target, count, width) => {
    const elementBytes = width * target.BYTES_PER_ELEMENT;
    const stride = view.byteStride ?? elementBytes;
    const start = (view.byteOffset ?? 0) + (offset ?? 0);
    const bytes = new Uint8Array(target.buffer);
    for (let i = 0; i < count; i++)
      bytes.set(bin.subarray(start + i * stride, start + i * stride + elementBytes), i * elementBytes);
  };
  if (a.bufferView !== undefined)
    fill(gltf.bufferViews[a.bufferView], a.byteOffset, result, a.count, n);
  if (a.sparse) {
    const { count, indices, values } = a.sparse;
    const at = new TYPES[indices.componentType](count);
    fill(gltf.bufferViews[indices.bufferView], indices.byteOffset, at, count, 1);
    const v = new Type(count * n);
    fill(gltf.bufferViews[values.bufferView], values.byteOffset, v, count, n);
    at.forEach((target, i) => result.set(v.subarray(i * n, i * n + n), target * n));
  }
  return { data: result, n, count: a.count, componentType: a.componentType, normalized: a.normalized };
};

// ---- output buffers -------------------------------------------------------
const chunks = [];
let binLength = 0;
let fallbackLength = 0;
const bufferViews = [];
const accessors = [];
const addRaw = (bytes, extra = {}) => {
  const pad = (4 - (binLength % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); binLength += pad; }
  const byteOffset = binLength;
  chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  binLength += bytes.byteLength;
  return bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.byteLength, ...extra }) - 1;
};
const bytesOf = (t) => new Uint8Array(t.buffer, t.byteOffset, t.byteLength);
const addCompressed = (typed, count, stride, mode, filter = "NONE", target) => {
  addRaw(MeshoptEncoder.encodeGltfBuffer(bytesOf(typed), count, stride, mode));
  const { byteOffset, byteLength } = bufferViews.pop(); // only the compressed view is kept
  const view = {
    buffer: 1, byteOffset: fallbackLength, byteLength: count * stride,
    extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset, byteLength, byteStride: stride, mode, count, ...(filter !== "NONE" && { filter }) } },
  };
  if (target) view.target = target;
  if (mode === "ATTRIBUTES" && target) view.byteStride = stride;
  fallbackLength += Math.ceil((count * stride) / 4) * 4;
  return bufferViews.push(view) - 1;
};
const minMax = (data, n) => {
  const min = Array(n).fill(Infinity), max = Array(n).fill(-Infinity);
  data.forEach((v, i) => { min[i % n] = Math.min(min[i % n], v); max[i % n] = Math.max(max[i % n], v); });
  return { min, max };
};
const typeName = { 1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4", 16: "MAT4" };
const addAccessor = (a) => accessors.push(a) - 1;

const addFloats = (data, n, bits, { target, bounds } = {}) => {
  const count = data.length / n;
  const encoded = MeshoptEncoder.encodeFilterExp(new Float32Array(data), count, n * 4, bits);
  return addAccessor({
    bufferView: addCompressed(encoded, count, n * 4, "ATTRIBUTES", "EXPONENTIAL", target),
    componentType: FLOAT, count, type: typeName[n], ...(bounds && minMax(data, n)),
  });
};
const addNormals = (data, target) => {
  const count = data.length / 3;
  const padded = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) padded.set(data.subarray(i * 3, i * 3 + 3), i * 4);
  const encoded = MeshoptEncoder.encodeFilterOct(padded, count, 8, 12);
  return addAccessor({
    bufferView: addCompressed(encoded, count, 8, "ATTRIBUTES", "OCTAHEDRAL", target),
    componentType: 5122, normalized: true, count, type: "VEC3",
  });
};

// ---- geometry -------------------------------------------------------------
const pick = (data, n, remap, count) => {
  const result = new data.constructor(count * n);
  remap.forEach((to, from) => {
    if (to !== 0xffffffff) for (let k = 0; k < n; k++) result[to * n + k] = data[from * n + k];
  });
  return result;
};
let trianglesBefore = 0, trianglesAfter = 0;
gltf.meshes.forEach((mesh) => mesh.primitives.forEach((prim) => {
  const attributes = Object.fromEntries(Object.entries(prim.attributes).map(([k, i]) => [k, read(i)]));
  const targets = (prim.targets ?? []).map((t) => Object.fromEntries(Object.entries(t).map(([k, i]) => [k, read(i)])));
  let indices = new Uint32Array(read(prim.indices).data);
  trianglesBefore += indices.length / 3;
  if (gltf.materials[prim.material]?.name === "Hunter_Hair" && HAIR_RATIO < 1) {
    const goal = Math.floor((indices.length * HAIR_RATIO) / 3) * 3;
    const [simplified, error] = MeshoptSimplifier.simplify(indices, attributes.POSITION.data, 3, goal, 0.01);
    console.log(`hair: ${indices.length / 3} -> ${simplified.length / 3} triangles, error ${error.toFixed(5)}`);
    indices = new Uint32Array(simplified);
  }
  trianglesAfter += indices.length / 3;
  const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true);

  prim.attributes = Object.fromEntries(Object.entries(attributes).map(([name, a]) => {
    const data = pick(a.data, a.n, remap, unique);
    if (name === "POSITION") return [name, addFloats(data, 3, 14, { target: 34962, bounds: true })];
    if (name === "NORMAL") return [name, addNormals(data, 34962)];
    if (name.startsWith("TEXCOORD")) return [name, addFloats(data, 2, 13, { target: 34962 })];
    if (name.startsWith("WEIGHTS") && a.componentType === FLOAT) {
      const q = new Uint8Array(data.length);
      for (let i = 0; i < unique; i++) {
        let sum = 0, big = 0;
        for (let k = 0; k < 4; k++) {
          sum += q[i * 4 + k] = Math.round(data[i * 4 + k] * 255);
          if (q[i * 4 + k] > q[i * 4 + big]) big = k;
        }
        if (sum) q[i * 4 + big] += 255 - sum;
      }
      return [name, addAccessor({ bufferView: addCompressed(q, unique, 4, "ATTRIBUTES", "NONE", 34962), componentType: UBYTE, normalized: true, count: unique, type: "VEC4" })];
    }
    const stride = a.n * data.BYTES_PER_ELEMENT;
    if (stride % 4) throw new Error(`${name}: unsupported stride ${stride}`);
    return [name, addAccessor({ bufferView: addCompressed(data, unique, stride, "ATTRIBUTES", "NONE", 34962), componentType: a.componentType, ...(a.normalized && { normalized: true }), count: unique, type: typeName[a.n] })];
  }));
  if (targets.length) prim.targets = targets.map((t) => Object.fromEntries(Object.entries(t).map(([name, a]) =>
    [name, addFloats(pick(a.data, a.n, remap, unique), a.n, name === "POSITION" ? 14 : 10, { target: 34962, bounds: name === "POSITION" })])));

  const small = unique < 65535;
  const packed = small ? new Uint16Array(indices) : indices;
  prim.indices = addAccessor({
    bufferView: addCompressed(packed, packed.length, small ? 2 : 4, "TRIANGLES", "NONE", 34963),
    componentType: small ? USHORT : UINT, count: packed.length, type: "SCALAR",
  });
}));

gltf.skins?.forEach((skin) => {
  const m = read(skin.inverseBindMatrices);
  skin.inverseBindMatrices = addAccessor({ bufferView: addRaw(m.data), componentType: FLOAT, count: m.count, type: "MAT4" });
});

// ---- animation: drop unused clips and keys that sit on a straight line -----
gltf.animations = gltf.animations.filter((clip) => !UNUSED_CLIPS.includes(clip.name));
const pool = new Map();
const addKeys = (data, n, bounds) => {
  const key = n + ":" + Buffer.from(bytesOf(data)).toString("base64");
  if (!pool.has(key)) pool.set(key, addAccessor({
    bufferView: addRaw(data), componentType: FLOAT, count: data.length / n, type: typeName[n], ...(bounds && minMax(data, n)),
  }));
  return pool.get(key);
};
let keysBefore = 0, keysAfter = 0;
gltf.animations.forEach((clip) => { clip.samplers = clip.samplers.map((s) => {
  const t = read(s.input).data;
  const v = read(s.output).data;
  const n = v.length / t.length; // morph weights hold several values per key
  const step = s.interpolation === "STEP";
  const type = gltf.accessors[s.output].type;
  const fits = (from, to) => { // can every key between from and to be rebuilt?
    for (let i = from + 1; i < to; i++) {
      const f = step ? 0 : (t[i] - t[from]) / (t[to] - t[from]);
      for (let k = 0; k < n; k++)
        if (Math.abs(v[from * n + k] + (v[to * n + k] - v[from * n + k]) * f - v[i * n + k]) > 2e-5) return false;
    }
    return true;
  };
  const keep = [0];
  for (let i = 2; i < t.length; i++) if (!fits(keep.at(-1), i)) keep.push(i - 1);
  if (t.length > 1) keep.push(t.length - 1);
  keysBefore += t.length; keysAfter += keep.length;
  const output = Float32Array.from(keep.flatMap((i) => [...v.subarray(i * n, i * n + n)]));
  return {
    input: addKeys(Float32Array.from(keep, (i) => t[i]), 1, true),
    output: addKeys(output, SIZE[type]),
    interpolation: s.interpolation ?? "LINEAR",
  };
}); });

// ---- textures: recompress the heavy ones as WebP ----------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "model-"));
gltf.images.forEach((image, i) => {
  const view = gltf.bufferViews[image.bufferView];
  let bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  const png = image.mimeType === "image/png";
  if (png || bytes.length > 80_000) {
    const from = path.join(tmp, `${i}-in`), to = path.join(tmp, `${i}.webp`);
    fs.writeFileSync(from, bytes);
    // WebP stores alpha losslessly, so 16 alpha steps instead of 256 halve the shirt print.
    const filter = image.name === "ShirtGraphic"
      ? ["-vf", "format=rgba,lutrgb=a='min(255,round(val/17)*17)'"] : [];
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", from, ...filter, "-c:v", "libwebp", "-quality", png ? "80" : "88", "-compression_level", "6", to]);
    console.log(`${image.name}: ${bytes.length} -> ${fs.statSync(to).size} bytes`);
    bytes = fs.readFileSync(to);
    image.mimeType = "image/webp";
  }
  image.bufferView = addRaw(new Uint8Array(bytes));
});
fs.rmSync(tmp, { recursive: true });
gltf.textures.forEach((texture) => {
  if (texture.source === undefined) return;
  texture.extensions = { ...texture.extensions, EXT_texture_webp: { source: texture.source } };
  delete texture.source;
});

// ---- write -----------------------------------------------------------------
const extensions = ["EXT_meshopt_compression", "KHR_mesh_quantization", "EXT_texture_webp"];
gltf.extensionsUsed = [...new Set([...(gltf.extensionsUsed ?? []), ...extensions])];
gltf.extensionsRequired = [...new Set([...(gltf.extensionsRequired ?? []), ...extensions])];
Object.assign(gltf, {
  bufferViews, accessors,
  buffers: [{ byteLength: binLength }, { byteLength: fallbackLength, extensions: { EXT_meshopt_compression: { fallback: true } } }],
});
const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
const json = pad(Buffer.from(JSON.stringify(gltf)), 0x20);
const body = pad(Buffer.concat(chunks), 0);
const header = Buffer.alloc(20);
header.write("glTF"); header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + json.length + body.length, 8);
header.writeUInt32LE(json.length, 12); header.write("JSON", 16);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(body.length, 0); binHeader.write("BIN\0", 4);
const glb = Buffer.concat([header, json, binHeader, body]);

// Encrypted files cannot be compressed by the host, so gzip before encrypting.
const zipped = gzipSync(glb, { level: 9 });
const iv = crypto.randomBytes(16);
const cipher = crypto.createCipheriv("aes-256-cbc", crypto.createHash("sha256").update(PASSWORD).digest(), iv);
fs.writeFileSync(out, Buffer.concat([iv, cipher.update(zipped), cipher.final()]));
console.log(`triangles ${trianglesBefore} -> ${trianglesAfter}, animation keys ${keysBefore} -> ${keysAfter}`);
console.log(`${src}: ${file.length} -> glb ${glb.length} (json ${json.length}) -> ${out}: ${fs.statSync(out).size} bytes`);
