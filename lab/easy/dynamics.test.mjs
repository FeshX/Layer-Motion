import test from 'node:test';
import assert from 'node:assert/strict';
import './dynamics.js';

const channel = {id:'tip', drive:{turn:1, tilt:-0.4}, hz:1.24, damping:0.34};
const make = (overrides={}) => new MotionBank([{...channel,...overrides}]);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-10, 'got '+a+' vs '+b);

test('a step excites a lag, overshoots and decays toward rest', () => {
  const bank = make();
  near(bank.step({turn:1},0).tip,-1);
  assert.ok(bank.step({turn:1},0.43).tip>0.25);
  near(bank.step({turn:1},12).tip,0);
  const input = {turn:0.7,tilt:0.5};
  near(make({follow:0.6}).reset(input).tip,0.3);
  assert.deepEqual(input,{turn:0.7,tilt:0.5});
});

test('fixed-input intervals compose across 30, 60 and 144 Hz', () => {
  const run = n => {
    const bank = make();
    bank.kick('tip',2);
    let out;
    for (let i=0;i<n;i++) out = bank.step({turn:0.84},1/n);
    return out.tip;
  };
  for (const n of [30,60,144]) near(run(n),run(1));
});

test('impulse agrees with the analytic impulse response at a quarter period', () => {
  const bank = make({hz:1,damping:0.6});
  bank.kick('tip',1);
  const t = 1 / (4 * 0.8);
  near(bank.step({},t).tip, Math.exp(-1.2*Math.PI*t)/(1.6*Math.PI));
  near(bank.reset().tip,0);
  near(bank.step({},t).tip,0);
});

test('different frequencies separate the motion, channels do not leak', () => {
  const bank = new MotionBank([channel,{...channel,id:'root',hz:3},
    {...channel,id:'other',drive:{other:1}}]);
  const out = bank.step({turn:1},0.18);
  assert.ok(out.tip<0 && out.root>0);
  near(out.other,0);
  assert.equal(make({limit:0.25}).step({turn:100},0).tip,-0.25);
  near(bank.step({turn:1},1e6).tip,0);
});

test('reject invalid presets, times and samples without partially advancing', () => {
  for (const patch of [{damping:1},{damping:0},{hz:-1},{hz:NaN},{limit:0},{drive:{x:Infinity}}])
    assert.throws(()=>make(patch));
  assert.throws(()=>new MotionBank([channel,channel]));
  const bank = new MotionBank([channel,{...channel,id:'b',drive:{bad:1}}]);
  assert.throws(()=>bank.step({turn:1,bad:NaN},0.1));
  assert.throws(()=>bank.step({},-1));
  assert.throws(()=>bank.kick('b',Infinity));
  near(bank.step({},0.1).tip,0);
});

test('retuning damping keeps displacement and velocity continuous', () => {
  const bank = make();
  bank.kick('tip',1);
  const dt=1e-7;
  const previous = bank.step({},0.1-dt).tip;
  const before = bank.step({},dt).tip;
  bank.setDamping(0.86);
  near(bank.step({},0).tip,before);
  const after = bank.step({},dt).tip;
  assert.ok(Math.abs((after-before)/dt-(before-previous)/dt)<1e-5);
  assert.throws(()=>bank.setDamping(1.1));
  near(bank.step({},5).tip,0);
});
