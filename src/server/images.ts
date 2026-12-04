export interface CleanImage {
  type: "image/png" | "image/jpeg";
  data: Uint8Array;
  width: number;
  height: number;
}

export const MAX_SIDE = 16384;
export const MAX_PIXELS = 120_000_000;

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT"]);

class Bad extends Error {}

const u32 = (b: Uint8Array, at: number) => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
const u16 = (b: Uint8Array, at: number) => (b[at]! << 8) | b[at + 1]!;

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function checkSize(width: number, height: number) {
  if (!width || !height) throw new Bad("This image has no size.");
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) throw new Bad(`Keep each side under ${MAX_SIDE} pixels.`);
}

function cleanPng(b: Uint8Array): CleanImage {
  const parts = [b.subarray(0, 8)];
  let at = 8;
  let width = 0;
  let height = 0;
  let ended = false;
  while (at + 12 <= b.length) {
    const len = u32(b, at);
    const type = String.fromCharCode(...b.subarray(at + 4, at + 8));
    const end = at + 12 + len;
    if (end > b.length) throw new Bad("This PNG is cut off.");
    if (Bun.hash.crc32(b.subarray(at + 4, at + 8 + len)) !== u32(b, at + 8 + len)) throw new Bad("This PNG is damaged.");
    if (parts.length === 1 && type !== "IHDR") throw new Bad("This PNG is damaged.");
    if (type === "IHDR") {
      width = u32(b, at + 8);
      height = u32(b, at + 12);
    }
    if (PNG_KEEP.has(type)) parts.push(b.subarray(at, end));
    at = end;
    if (type === "IEND") {
      ended = true;
      break;
    }
  }
  if (!ended) throw new Bad("This PNG is cut off.");
  checkSize(width, height);
  return { type: "image/png", data: concat(parts), width, height };
}

function exifOrientation(seg: Uint8Array) {
  if (String.fromCharCode(...seg.subarray(0, 6)) !== "Exif\0\0") return 1;
  const t = seg.subarray(6);
  const little = t[0] === 0x49;
  const r16 = (at: number) => (little ? t[at]! | (t[at + 1]! << 8) : u16(t, at));
  const r32 = (at: number) => (little ? (t[at]! | (t[at + 1]! << 8) | (t[at + 2]! << 16) | (t[at + 3]! << 24)) >>> 0 : u32(t, at));
  const ifd = r32(4);
  if (ifd + 2 > t.length) return 1;
  const count = r16(ifd);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > t.length) break;
    if (r16(e) === 0x0112) {
      const v = r16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

function orientationSegment(o: number) {
  const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0, 0, 0];
  const body = [...[0x45, 0x78, 0x69, 0x66, 0, 0], ...tiff];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 0xff, ...body]);
}

const keepJpegSegment = (marker: number, seg: Uint8Array) => {
  if (marker === 0xe0) return String.fromCharCode(...seg.subarray(0, 5)) === "JFIF\0";
  if (marker === 0xe2) return String.fromCharCode(...seg.subarray(0, 12)) === "ICC_PROFILE\0";
  if (marker === 0xee) return String.fromCharCode(...seg.subarray(0, 5)) === "Adobe";
  return marker >= 0xc0 && marker <= 0xdf;
};

function cleanJpeg(b: Uint8Array): CleanImage {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let at = 2;
  let width = 0;
  let height = 0;
  let orientation = 1;
  let scanned = false;
  while (at < b.length) {
    if (b[at] !== 0xff) throw new Bad("This JPEG is damaged.");
    const marker = b[at + 1]!;
    if (marker === 0xff) {
      at++;
      continue;
    }
    if (marker === 0xd9) {
      if (!scanned) throw new Bad("This JPEG has no picture.");
      parts.push(b.subarray(at, at + 2));
      checkSize(width, height);
      if (orientation !== 1) parts.splice(1, 0, orientationSegment(orientation));
      return { type: "image/jpeg", data: concat(parts), width, height };
    }
    if (at + 4 > b.length) break;
    const len = u16(b, at + 2);
    const end = at + 2 + len;
    if (len < 2 || end > b.length) throw new Bad("This JPEG is cut off.");
    const seg = b.subarray(at + 4, end);
    if (marker === 0xe1) orientation = exifOrientation(seg);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      height = u16(b, at + 5);
      width = u16(b, at + 7);
    }
    if (keepJpegSegment(marker, seg)) parts.push(b.subarray(at, end));
    at = end;
    if (marker === 0xda) {
      scanned = true;
      let i = at;
      while (i + 1 < b.length && !(b[i] === 0xff && b[i + 1] !== 0 && (b[i + 1]! < 0xd0 || b[i + 1]! > 0xd7) && b[i + 1] !== 0xff)) i++;
      parts.push(b.subarray(at, i));
      at = i;
    }
  }
  throw new Bad("This JPEG is cut off.");
}

export function cleanImage(bytes: Uint8Array): CleanImage | { error: string } {
  try {
    if (PNG_SIG.every((v, i) => bytes[i] === v)) return cleanPng(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return cleanJpeg(bytes);
    return { error: "Choose a PNG or JPEG image." };
  } catch (e) {
    if (e instanceof Bad) return { error: e.message };
    throw e;
  }
}
