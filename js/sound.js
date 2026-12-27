// Everything you hear: recorded Hanoi streets, passing scooters, people talking near you, and the bicycle itself.
import { file } from './files.js';

const load = async (ctx, name) => ctx.decodeAudioData(await (await file(`${name}.mp3`)).arrayBuffer());

export function makeSound() {
  let ctx, out, clips = {}, loops = {}, tyres, lines = [], listener, talkAt = 2, still = 0;
  const heard = new Map(), passing = [];
  const ramp = (param, v, s = 0.3) => param.setTargetAtTime(v, ctx.currentTime, s);

  function loop(buffer) {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    Object.assign(s, { buffer, loop: true, loopStart: 0.06, loopEnd: buffer.duration - 0.06 }); // MP3 files begin and end with a moment of silence
    g.gain.value = 0;
    s.connect(g).connect(out);
    s.start();
    return g.gain;
  }
  // Play a clip from a place in the street. `who` may move: call move() with it as it does.
  function from(buffer, who, volume, reach) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), at = new PannerNode(ctx, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: reach, rolloffFactor: 1.4, positionX: who.x, positionY: 1.5, positionZ: who.z });
    s.buffer = buffer;
    g.gain.value = volume;
    s.connect(g).connect(at).connect(out);
    s.start();
    const move = () => { at.positionX.value = who.x; at.positionZ.value = who.z; };
    s.onended = () => { passing.splice(passing.indexOf(move), 1); };
    passing.push(move);
    return s;
  }

  return {
    get on() { return ctx?.state === 'running'; },
    get muted() { return out ? out.gain.value === 0 : false; },
    // Browsers only allow sound after a click, so this runs when the ride starts.
    async start() {
      if (ctx) return ctx.resume();
      ctx = new AudioContext();
      const squeeze = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.connect(squeeze).connect(ctx.destination);
      listener = ctx.listener;
      const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = ctx.createBufferSource(), band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 700, Q: 0.6 }), g = ctx.createGain();
      Object.assign(n, { buffer: hiss, loop: true });
      g.gain.value = 0;
      n.connect(band).connect(g).connect(out);
      n.start();
      tyres = [g.gain, band.frequency];
      lines = await (await file('lines.json')).json();
      const files = ['street', 'calm', 'pass1', 'pass2', ...lines.map((l) => `say-${l.id}`)];
      await Promise.all(files.map(async (f) => { clips[f] = await load(ctx, f); if (f === 'street' || f === 'calm') loops[f] = loop(clips[f]); }));
    },
    mute(yes) { if (out) out.gain.value = yes ? 0 : 1; },
    pause(yes) { if (ctx) yes ? ctx.suspend() : ctx.resume(); },
    tone(type, freqs, volume, length, delay = 0) {
      if (!ctx) return;
      const t = ctx.currentTime + delay, gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.008, length / 4));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      gain.connect(out);
      for (const f of freqs) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(gain); o.start(t); o.stop(t + length); }
    },
    // `quiet` is 1 beside the lake and 0 in the busy streets.
    update(p, quiet, riders, time) {
      if (!ctx) return;
      const v = Math.abs(p.v), s = Math.sin(p.angle), c = Math.cos(p.angle), l = listener;
      if (l.positionX) { l.positionX.value = p.x; l.positionY.value = 1.6; l.positionZ.value = p.z; l.forwardX.value = s; l.forwardY.value = 0; l.forwardZ.value = c; }
      else { l.setPosition(p.x, 1.6, p.z); l.setOrientation(s, 0, c, 0, 1, 0); }
      ramp(tyres[0], 0.035 * Math.min(1, v / 8)); ramp(tyres[1], 350 + v * 90);
      if (loops.street && loops.calm) { ramp(loops.street, 0.42 * (1 - quiet * 0.8), 1); ramp(loops.calm, 0.15 + 0.45 * quiet, 1); }
      for (const move of passing) move();
      for (const r of riders) { // the recording is loudest after about 2.5 seconds, so start it while the scooter is still on its way
        const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz), closing = (dx * (Math.sin(r.angle) * r.v - s * p.v) + dz * (Math.cos(r.angle) * r.v - c * p.v)) / (d || 1);
        if (d > 26 || closing < 1 || d / closing > 3 || time < (r.quietUntil ?? 0) || passing.length > 6 || !clips.pass2) continue;
        r.quietUntil = time + 9;
        const clip = from(clips[r.n % 2 ? 'pass1' : 'pass2'], r, 0.75, 5);
        clip.playbackRate.value = 0.9 + (r.n % 5) * 0.06;
      }
    },
    // Lets the nearest person say something. Returns [who, line, seconds] when somebody starts to speak.
    talk(p, folk, time, kinds) {
      if (!clips['say-chao'] || (!kinds && time < talkAt)) return null;
      let who = null, best = kinds ? 12 : 9;
      for (const f of folk) { const d = Math.hypot(f.x - p.x, f.z - p.z); if (d < best && f !== still) { best = d; who = f; } }
      if (!who) { talkAt = time + 0.4; return null; }
      const wanted = kinds ?? (who.beer ? ['beer', 'beer', 'chat'] : who.clip === 'walk' ? ['chat', 'hello'] : who.sells ? ['sell'] : ['chat', 'sell', 'chat', 'hello']), kind = wanted[Math.floor(Math.random() * wanted.length)];
      const ready = lines.filter((l) => clips[`say-${l.id}`]), fits = ready.filter((l) => l.kind === kind && (l.who === 'f') === (who.who % 2 === 0));
      const line = (fits.length ? fits : ready.filter((l) => l.kind === 'chat' && (l.who === 'f') === (who.who % 2 === 0))).sort((a, b) => (heard.get(a.id) ?? -1) - (heard.get(b.id) ?? -1) + (Math.random() - 0.5) * 20)[0];
      if (!line) { talkAt = time + 0.4; return null; } // that voice is still loading
      heard.set(line.id, time);
      still = who;
      const clip = clips[`say-${line.id}`];
      from(clip, who, 1.5, 3.5);
      talkAt = time + clip.duration + 1.2 + Math.random() * 3;
      return [who, line, clip.duration];
    },
  };
}
