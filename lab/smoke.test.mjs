import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseLayerRoles, createLayerSetMeasurer, generateIkiFromLayerSet } from '@ikijs/editor';
import { landParts } from '@ikijs/engine';
import { parseIkiModel } from '@ikijs/format';
import { Skeleton, makeSlot, makeAttachment } from '../third_party_local/rigby-0.6.2/src/core/model.js';
import { autoRig } from '../third_party_local/rigby-0.6.2/src/core/autorig.js';
import { transform } from '../third_party_local/rigby-0.6.2/src/core/math.js';
import { Animation, setKey } from '../third_party_local/rigby-0.6.2/src/core/animation.js';
import { encodePng, alphaOf } from '../third_party_local/rigby-0.6.2/src/mcp/png.js';
import { workfileBytes, exportWithAtlas } from '../third_party_local/rigby-0.6.2/src/cli/project.js';
import { readFixture, splitFlat } from './fixture.mjs';

const shots = [
  {}, { ParamAngleX: -15 }, {}, { ParamAngleX: 15 }, {},
  { ParamEyeLOpen: 0, ParamEyeROpen: 0 }, {}, { ParamMouthOpenY: 1 }, {},
];
const times = shots.map((_, i) => i / (shots.length - 1));
function error(a, b) {
  assert.equal(a.length, b.length);
  return Math.max(...Array.from(a, (v, i) => Math.abs(v - b[i])));
}

function prepare({ images, size }) {
  const crops = new Map(), pngs = new Map();
  const measure = createLayerSetMeasurer(size);
  for (const { role, fileName } of parseLayerRoles([...images.keys()].map(n => n + '.png'))) {
    const rgba = images.get(role);
    const { x, y, w, h } = measure.add({ role, fileName, rgba }).bbox;
    const data = new Uint8Array(w*h*4);
    for (let i = 0; i < h; i++) {
      const start = ((y+i)*size.width+x)*4;
      data.set(rgba.subarray(start, start+w*4), i*w*4);
    }
    const crop = { x, y, width: w, height: h, data };
    crops.set(role, crop);
    pngs.set(role, encodePng(crop));
  }
  assert.equal(crops.size, images.size);
  const { layers, turnOptions } = measure.finish();
  const model = generateIkiFromLayerSet(layers, size, turnOptions);
  model.textures = [];
  for (const part of model.parts) {
    const source = 'data:image/png;base64,' + Buffer.from(pngs.get(part.id)).toString('base64');
    const index = model.textures.push({ source }) - 1;
    part.texture = { index, uv: { x: 0, y: 0, width: 1, height: 1 } };
  }
  assert.equal(parseIkiModel(model).textures.length, images.size);
  return { model, crops, pngs, size };
}

function newDoc(name, crops) {
  const doc = new Skeleton();
  doc.name = name;
  for (const [id, { width, height }] of crops) doc.images.push({ name: id, path: null, width, height });
  return doc;
}

function puppet({ crops, size }) {
  const doc = newDoc('puppet', crops);
  for (const [id, { x, y, width, height }] of crops) {
    const local = transform(x+(width-size.width)/2, (size.height-height)/2-y, 0);
    doc.slots.push(makeSlot(id, 0, makeAttachment(id, id, local, width, height)));
  }
  autoRig(doc, key => alphaOf(crops.get(key)), {
    meshes: 'none', sides: { eye_L: 'l', eye_R: 'r' },
    roles: { body: 'torso', face: 'head', eye_L: 'eye', eye_R: 'eye', mouth: 'mouth', nose: 'nose' },
  });
  const head = doc.bones.findIndex(b => b.name === 'head');
  assert.ok(head > 0, 'head bone required');
  const clip = new Animation('tilt', 1);
  for (const [t, angle] of [[0,0],[0.25,-12],[0.75,12],[1,0]])
    setKey(clip.boneTimelineMut(head).rotate, t, angle);
  doc.animations.push(clip);
  return doc;
}

function bake({ model, crops }) {
  const doc = newDoc('turn', crops);
  const clip = new Animation('turn', 1);
  const parts = [...model.parts].sort((a, b) => a.order - b.order);
  const frames = shots.map(values => landParts(model, values, parts.map(p => p.id)));
  for (const { id, mesh } of parts) {
    const slot = doc.slots.length;
    const base = frames[0].get(id);
    const { width, height } = crops.get(id);
    doc.slots.push(makeSlot(id, 0, {
      type: 'mesh', name: id, image: id, width, height, color: [1,1,1,1],
      vertices: [...base], uvs: mesh.uvs, triangles: mesh.indices, hull: 0, edges: null, weights: null,
    }));
    const keys = [];
    frames.forEach((f, i) => setKey(keys, times[i], {
      offset: 0, vertices: Array.from(f.get(id), (v, j) => v - base[j]),
    }));
    clip.deform.push({ skin: null, slot, attachment: id, keys });
  }
  doc.animations.push(clip);
  return { doc, frames };
}

for (const source of ['layers', 'flat']) test(source + ' to 2D and 2.5D via C# core', async () => {
  const root = import.meta.dirname;
  mkdirSync(join(root,'output'), { recursive: true });
  const out = mkdtempSync(join(root,'output',source+'-'));
  const fixture = await readFixture();
  const input = prepare(source === 'flat' ? splitFlat(fixture) : fixture);
  const { doc, frames } = bake(input);
  writeFileSync(join(out,'times.json'), JSON.stringify(times));
  writeFileSync(join(out,'turn.iki'), JSON.stringify(input.model));
  for (const rig of [puppet(input), doc]) {
    const path = join(out, rig.name);
    writeFileSync(path + '.rigby', workfileBytes(rig, input.pngs));
    const cli = join(root,'../third_party_local/rigby-0.6.2/bin/rigby.js');
    const audit = JSON.parse(execFileSync(process.execPath, [cli,'validate',path+'.rigby','--json']));
    assert.ok(audit.valid);
    assert.equal(audit.checks.jsonRoundTrip, 'ok');
    if (audit.warnings.length) console.log(rig.name, audit.warnings);
    const report = await exportWithAtlas(path + '.rigby', path + '.json');
    assert.deepEqual(report.missingImages, []);
  }
  execFileSync('dotnet', ['run','--project',join(root,'dotnet','Check.csproj'),'--',out], { stdio: 'inherit' });
  const read = name => JSON.parse(readFileSync(join(out, name + '.frames.json'), 'utf8'));
  const tilt = read('puppet'), turn = read('turn');
  assert.ok(error(tilt[0].face, tilt[2].face) > 1);
  assert.ok(error(tilt[0].face, tilt.at(-1).face) < 0.001);
  assert.ok(error(tilt[0].body, tilt[2].body) < 0.001);
  let maxError = 0;
  frames.forEach((frame, i) => {
    assert.equal(frame.size, input.crops.size);
    for (const [id, positions] of frame)
      maxError = Math.max(maxError, error(positions, turn[i][id]));
  });
  console.log({ out, maxError, frames: frames.length });
  assert.ok(maxError < 0.001);
  for (const [i, part] of [[1,'face'],[3,'face'],[5,'eye_L'],[5,'eye_R'],[7,'mouth']])
    assert.ok(error(turn[0][part], turn[i][part]) > 0.01, part + ' should move');
});
