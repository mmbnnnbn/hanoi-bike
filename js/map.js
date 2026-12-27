// The round map in the corner and the big map with every place on it. Pick a place and both show the way there.
import { PLACES } from './world.js';

export function makeMap(world, p, found, small, big) {
  const [x0, z0, x1, z1] = world.bounds, W = Math.ceil(x1 - x0), H = Math.ceil(z1 - z0);
  const sheet = Object.assign(document.createElement('canvas'), { width: W, height: H }); // one pixel per metre
  const g = sheet.getContext('2d'), shape = (ring) => { g.beginPath(); for (const [x, z] of ring) g.lineTo(x - x0, z - z0); };
  g.fillStyle = '#3b4148'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#4f6b46'; for (const r of world.grass) { shape(r); g.fill(); }
  g.fillStyle = '#4b9aa8'; for (const r of world.water) { shape(r); g.fill(); }
  g.fillStyle = '#4f6b46'; for (const r of world.islands) { shape(r); g.fill(); }
  g.lineCap = g.lineJoin = 'round';
  for (const kind of [2, 1, 0]) for (const r of world.roads) if (r.kind === kind) { shape(r.line); g.strokeStyle = ['#ffe9b8', '#e6e3da', '#8b9096'][kind]; g.lineWidth = Math.max(3, r.width); g.stroke(); }

  let target = null, way = null;
  const R = 150, zoom = 1.15;
  small.width = small.height = R * 2;
  const path = () => (way ? [[p.x, p.z], ...way.from(p.x, p.z)] : []);
  const dot = (c, x, y, r, done, chosen) => {
    c.beginPath(); c.arc(x, y, r, 0, 7);
    c.fillStyle = chosen ? '#e02b20' : done ? '#8fc98a' : '#ffcf33'; c.fill();
    c.lineWidth = r / 4; c.strokeStyle = chosen ? '#fff' : done ? '#234a26' : '#7a1b14'; c.stroke();
  };
  const open = (q) => q.night && world.hours.night;
  const alarm = (c, x, y, r) => { // the night market is open: a red ! that swells and shrinks
    const k = r * (1 + 0.12 * Math.sin(performance.now() / 260));
    c.beginPath(); c.arc(x, y, k * 1.45, 0, 7); c.fillStyle = 'rgba(255,190,60,.35)'; c.fill();
    c.beginPath(); c.arc(x, y, k, 0, 7); c.fillStyle = '#e02b20'; c.fill(); c.lineWidth = r / 6; c.strokeStyle = '#ffe28a'; c.stroke();
    c.fillStyle = '#fff'; c.font = `800 ${k * 1.6}px "Segoe UI", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', x, y);
  };
  const label = (c, text, x, y, size, align = 'center') => {
    c.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`; c.textAlign = align; c.textBaseline = 'middle';
    c.lineWidth = size / 3.5; c.strokeStyle = 'rgba(20,24,28,.9)'; c.strokeText(text, x, y); c.fillStyle = '#fff8e7'; c.fillText(text, x, y);
  };
  const arrow = (c, x, y, angle, k) => {
    c.save(); c.translate(x, y); c.rotate(angle); c.scale(k, k);
    c.beginPath(); c.moveTo(0, -15); c.lineTo(11, 13); c.lineTo(0, 7); c.lineTo(-11, 13); c.closePath();
    c.fillStyle = '#2f7be0'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); c.restore();
  };

  function drawSmall() {
    const c = small.getContext('2d'), s = Math.sin(p.angle), k = Math.cos(p.angle), cy = R * 1.25;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#23282d'; c.fillRect(0, 0, R * 2, R * 2);
    c.translate(R, cy); c.rotate(p.angle + Math.PI); c.scale(zoom, zoom); // the way you face is up
    c.drawImage(sheet, x0 - p.x, z0 - p.z);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const at = (x, z) => { const dx = x - p.x, dz = z - p.z; return [R + (-dx * k + dz * s) * zoom, cy - (dx * s + dz * k) * zoom]; };
    if (way) { c.beginPath(); for (const q of path()) c.lineTo(...at(...q)); c.lineWidth = 9; c.lineJoin = 'round'; c.strokeStyle = '#e02b20'; c.stroke(); }
    for (const q of [...PLACES].sort((a, b) => (open(a) ? 1 : 0) - (open(b) ? 1 : 0))) { // places off the map sit at the edge to show the way
      let [x, y] = at(q.x, q.z);
      const d = Math.hypot(x - R, y - R), most = R - 14, off = d > most, chosen = q === target;
      if (off && found.has(q.name) && !chosen && !open(q)) continue;
      if (off) { x = R + ((x - R) * most) / d; y = R + ((y - R) * most) / d; }
      if (open(q)) { alarm(c, off ? R + (x - R) * 0.93 : x, off ? R + (y - R) * 0.93 : y, 17); if (!off) label(c, 'Chợ đêm: open', Math.max(70, Math.min(R * 2 - 70, x)), y - 34, 19); continue; }
      dot(c, x, y, chosen ? 13 : off ? 7 : 11, found.has(q.name), chosen);
      if (!off) label(c, q.short ?? q.name, Math.max(70, Math.min(R * 2 - 70, x)), y - 23, 19);
    }
    const n = at(p.x, p.z - 1e4), d = Math.hypot(n[0] - R, n[1] - R);
    label(c, 'N', R + ((n[0] - R) / d) * (R - 15), R + ((n[1] - R) / d) * (R - 15), 24);
    arrow(c, R, cy, 0, 1);
  }

  const canvas = big.querySelector('canvas'), list = big.querySelector('ul'), hint = big.querySelector('#hint');
  let scale = 1;
  function drawBig() {
    const box = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio, 2), c = canvas.getContext('2d');
    canvas.width = box.width * k; canvas.height = box.height * k;
    scale = Math.min(box.width / W, box.height / H);
    c.scale(k, k);
    c.drawImage(sheet, 0, 0, W * scale, H * scale);
    const at = (x, z) => [(x - x0) * scale, (z - z0) * scale];
    if (way) { c.beginPath(); for (const q of path()) c.lineTo(...at(...q)); c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = '#e02b20'; c.stroke(); }
    const taken = [];
    PLACES.forEach((q, i) => { const [x, y] = at(q.x, q.z); if (open(q)) { alarm(c, x, y, 14); taken.push([x - 20, y - 20, x + 20, y + 20]); return; } dot(c, x, y, 10, found.has(q.name), q === target); c.fillStyle = q === target ? '#fff' : '#1d2226'; c.font = '700 11px "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, x, y + 0.5); taken.push([x - 11, y - 11, x + 11, y + 11]); });
    for (const q of [...PLACES].sort((a, b) => (b === target) - (a === target) || (open(b) ? 1 : 0) - (open(a) ? 1 : 0))) { // names only where they do not cover something; numbers say the rest
      const [x, y] = at(q.x, q.z), name = open(q) ? 'Night market open' : q.short ?? q.name, gap = open(q) ? 22 : 14; c.font = '600 12px "Segoe UI", sans-serif'; const w = c.measureText(name).width;
      for (const [a, b] of [[x + gap, y], [x - gap - w, y], [x - w / 2, y - 18], [x - w / 2, y + 18]]) {
        const r = [a, b - 8, a + w, b + 8];
        if (r[0] < 2 || r[2] > W * scale - 2 || r[1] < 2 || taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) continue;
        taken.push(r); label(c, name, a, b, 12, 'left'); break;
      }
    }
    arrow(c, ...at(p.x, p.z), Math.PI - p.angle, 0.7);
    const away = way && path().reduce((sum, q, i, l) => sum + (i ? Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0), 0);
    hint.textContent = target ? `${target.name}: follow the red line, about ${Math.max(10, Math.round(away / 10) * 10)} m.` : 'Tap a place to see the way there. Yellow: still to find. Green: found.';
    list.replaceChildren(...PLACES.map((q, i) => {
      const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('b');
      name.textContent = `${open(q) ? '❗ ' : ''}${i + 1}. ${q.name}${found.has(q.name) ? ' ✓' : ''}${open(q) ? ' (open now)' : ''}`;
      b.append(name, q.note);
      b.setAttribute('aria-pressed', q === target);
      b.addEventListener('click', () => choose(q));
      li.append(b);
      return li;
    }));
  }
  function choose(q) {
    target = q === target ? null : q;
    way = target && world.wayTo(target.x, target.z, target.r);
    const top = list.scrollTop, spot = PLACES.indexOf(q), focused = list.contains(document.activeElement);
    if (big.open) drawBig();
    list.scrollTop = top;
    if (focused) list.children[spot].firstChild.focus();
  }
  canvas.addEventListener('click', (e) => {
    const near = PLACES.map((q) => [Math.hypot((q.x - x0) * scale - e.offsetX, (q.z - z0) * scale - e.offsetY), q]).sort((a, b) => a[0] - b[0])[0];
    if (near[0] < 28) choose(near[1]);
  });
  addEventListener('resize', () => { if (big.open) drawBig(); });
  return { drawSmall, open() { big.showModal(); drawBig(); }, reached(q) { if (q === target) choose(q); }, get target() { return target; } };
}
