// A tiny PSD for the parser test. Only 8-bit RGB, uncompressed normal layers.
import assert from 'node:assert/strict';
import Psd from '@webtoon/psd';
import { buildParts, detectLayout } from '../third_party_local/lobe/src/core/segmentation.ts';

const join = Buffer.concat;
const u16 = n => Buffer.from([n >>> 8, n]);
const u32 = n => Buffer.from([n >>> 24, n >>> 16, n >>> 8, n]);
const block = bytes => join([u32(bytes.length), bytes]);
const specs = [
  ['body', 48, 144, 160, 110, [68, 118, 140]],
  ['face', 52, 20, 152, 140, [248, 208, 176]],
  ['eye_L', 154, 77, 26, 16, [40, 39, 48]],
  ['eye_R', 76, 77, 26, 16, [40, 39, 48]],
  ['nose', 125, 104, 6, 4, [208, 130, 105]],
  ['mouth', 110, 121, 36, 6, [126, 60, 78]],
];

function makePsd(size) {
  const records = [], channels = [];
  const merged = Buffer.alloc(3 * size * size);
  for (const [name, left, top, w, h, rgb] of specs) {
    const alpha = Buffer.alloc(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (((2*x+1)/w-1)**2 + ((2*y+1)/h-1)**2 > 1) continue;
      alpha[y*w+x] = 255;
      rgb.forEach((v, c) => { merged[c*size*size+(top+y)*size+left+x] = v; });
    }
    const label = Buffer.alloc(Math.ceil((name.length + 1) / 4) * 4);
    label[0] = name.length;
    label.write(name, 1, 'ascii');
    records.push(u32(top), u32(left), u32(top+h), u32(left+w), u16(4));
    for (const c of [0, 1, 2, -1]) {
      records.push(u16(c), u32(2+w*h));
      channels.push(u16(0), c < 0 ? alpha : Buffer.alloc(w*h, rgb[c]));
    }
    records.push(Buffer.from('8BIMnorm'), Buffer.from([255,0,0,0]), block(join([u32(0),u32(0),label])));
  }
  const raw = join([u16(specs.length), ...records, ...channels]);
  const info = join([raw, Buffer.alloc((4 - raw.length % 4) % 4)]);
  return join([Buffer.from('8BPS'),u16(1),Buffer.alloc(6),u16(3),u32(size),u32(size),
    u16(8),u16(3),u32(0),u32(0),block(join([block(info),u32(0)])),u16(0),merged]);
}

export async function readFixture() {
  const psd = Psd.parse(Uint8Array.from(makePsd(256)).buffer);
  const { width, height } = psd;
  const images = new Map();
  // Give each part a full canvas so both rigs see the same coordinates.
  for (const [name, left, top, w, h, rgb] of specs) {
    const layer = psd.layers.find(l => l.name === name);
    assert.deepEqual([layer.left, layer.top, layer.width, layer.height], [left, top, w, h]);
    const pixels = await layer.composite();
    const data = new Uint8Array(4 * width * height);
    for (let y = 0; y < h; y++)
      data.set(pixels.subarray(y*w*4, (y+1)*w*4), ((top+y)*width+left)*4);
    const center = 4*((top+h/2)*width+left+w/2);
    assert.deepEqual([...data.slice(center,center+4)], [...rgb,255]);
    images.set(name, data);
  }
  return { images, size: { width, height } };
}

export function splitFlat({ images, size }) {
  // Binary alpha for this fixture only. No layer names or masks go to detectLayout.
  const data = new Uint8ClampedArray(size.width * size.height * 4);
  for (const layer of images.values())
    for (let i = 0; i < data.length; i += 4)
      if (layer[i+3]) data.set(layer.subarray(i,i+4), i);
  const src = { ...size, data };
  const layout = detectLayout(src);
  assert.ok(layout && layout.eyeL.x < layout.eyeR.x);
  const split = buildParts(src, layout);
  const roles = { body: 'body', face: 'face', mouth: 'mouth', eye_l: 'eye_R', eye_r: 'eye_L',
    back_hair: 'hair_back', front_hair: 'hair_front' };
  const layers = new Map();
  for (const { id, image, x, y } of split.parts) {
    if (!image.data.some((c, i) => i % 4 === 3 && c > 0)) continue;
    const rgba = new Uint8Array(data.length);
    const stride = image.width * 4;
    for (let i = 0; i < image.height; i++)
      rgba.set(image.data.subarray(i*stride, (i+1)*stride), ((y+i)*size.width+x)*4);
    assert.ok(roles[id], id);
    layers.set(roles[id], rgba);
  }
  for (const id of ['body','face','eye_L','eye_R','mouth']) assert.ok(layers.has(id), id);
  return { images: layers, size };
}
