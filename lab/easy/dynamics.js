// Layer Motion • MIT
// A bank of uncoupled, underdamped harmonic oscillators. Inputs are abstract
// control signals. No rig file, SDK, particle chain or vendor runtime is used.
(() => {
  'use strict';
  const finite = (x, name) => {
    if (!Number.isFinite(x)) throw new TypeError(name + ' must be finite');
    return x;
  };

  class MotionBank {
    constructor(channels) {
      this.modes = new Map();
      for (const {id, drive, hz, damping, lag = 1, follow = 0, limit = 1} of channels) {
        if (typeof id !== 'string' || !id || this.modes.has(id)) throw new Error('Invalid or duplicate channel');
        const weights = Object.entries(drive);
        if (!weights.length) throw new Error('Missing drive for ' + id);
        for (const [key, weight] of weights) finite(weight, key);
        const omega = finite(hz, 'hz') * 2 * Math.PI;
        if (!(hz > 0 && hz <= 120 && finite(damping, 'damping') > 0 && damping < 1 &&
              finite(limit, 'limit') > 0)) throw new RangeError('Expected 0 < hz <= 120, 0 < damping < 1, limit > 0');
        this.modes.set(id, {
          weights, limit, lag: finite(lag, 'lag'), follow: finite(follow, 'follow'),
          decay: omega * damping, rate: omega * Math.sqrt(1 - damping ** 2),
          omega2: omega ** 2, position: 0, velocity: 0
        });
      }
    }

    setDamping(value) {
      if (!(finite(value, 'damping') > 0 && value < 1)) throw new RangeError('Expected 0 < damping < 1');
      for (const m of this.modes.values()) {
        m.decay = Math.sqrt(m.omega2) * value;
        m.rate = Math.sqrt(m.omega2 * (1 - value ** 2));
      }
    }

    reset(inputs = {}) {
      return this._advance(inputs, 0, true);
    }

    // An instantaneous change in velocity, in input units per second.
    kick(id, delta) {
      const m = this.modes.get(id);
      if (!m) throw new Error('Unknown channel ' + id);
      m.velocity = finite(m.velocity + finite(delta, 'delta'), 'velocity');
    }

    step(inputs, seconds) {
      if (finite(seconds, 'seconds') < 0) throw new RangeError('Negative time');
      return this._advance(inputs, seconds, false);
    }

    _advance(inputs, dt, reset) {
      const result = Object.create(null);
      const goals = [];
      // Validate the whole frame before changing any state.
      for (const [id, m] of this.modes) {
        let goal = 0;
        for (const [key, weight] of m.weights) {
          if (Object.hasOwn(inputs, key)) goal += weight * finite(inputs[key], key);
        }
        goals.push([id, m, finite(goal, 'target')]);
      }
      for (const [id, m, goal] of goals) {
        if (reset || dt * m.decay > 50) {
          m.position = goal;
          m.velocity = 0;
        } else if (dt) {
          // Solve x'' + 2a x' + w² x = 0 over one hold interval.
          // x is displacement from the input goal, a = damping * w.
          const x = m.position - goal;
          const v = m.velocity;
          const envelope = Math.exp(-m.decay * dt);
          const c = envelope * Math.cos(m.rate * dt);
          const s = envelope * Math.sin(m.rate * dt) / m.rate;
          m.position = goal + x * c + (v + m.decay * x) * s;
          m.velocity = v * c - (m.omega2 * x + m.decay * v) * s;
        }
        const response = m.lag * (m.position - goal) + m.follow * m.position;
        result[id] = Math.min(m.limit, Math.max(-m.limit, response));
      }
      return result;
    }
  }
  globalThis.MotionBank = MotionBank;
})();
