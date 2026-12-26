// Preview of a raising apparatus, for the designer's "Choose the raising apparatus" step.
// The designer opens the viewer with "&pv=1" after the design in the link (usually in a frame).
// Only the raising plays, over and over, for every bent in order: each one's rig set-up, lift,
// setting down and standing, and any post hinges (H) after. Framing on the carts is
// skipped; the state still counts every earlier step, so each bent appears already framed. A bent
// the rig can't raise ends the run with its stop step.
const RAISE = new Set(['R', 'L', 'D', 'X', 'H', 'STOP']);

export const isPreview = () => /[#&]pv=1\b/.test(location.hash);

// [start, end] times of the runs of raising steps of every bent
export function previewSegs(tl, n) {
  const segs = [];
  for (const s of tl.steps) {
    if (s.bent === null || !RAISE.has(s.stg)) continue;
    const a = s.t0, b = s.t0 + s.dur, last = segs.at(-1);
    if (last && Math.abs(last[1] - a) < 1e-6) last[1] = b; else segs.push([a, b]);
  }
  return segs;
}

// the next time when playing on from T by dt; jumps between runs and starts over after the last
export function previewAdvance(segs, T, dt) {
  if (!segs.length) return T + dt;
  let k = segs.findIndex(([, b]) => T < b - 1e-6);
  if (k < 0) return segs[0][0];
  if (T < segs[k][0]) return segs[k][0];
  const t = T + dt;
  if (t < segs[k][1]) return t;
  return k + 1 < segs.length ? segs[k + 1][0] : segs[0][0];
}

// the frame's look: just the 3D stage and its step caption
export function previewLayout(apparatus) {
  document.body.classList.add('preview');
  const st = document.createElement('style');
  st.textContent = 'body.preview header,body.preview aside,body.preview .ctl,body.preview .views,body.preview #notes,body.preview #mkey{display:none!important}' +
    'body.preview .wrap{display:block;padding:0}body.preview .stage{min-height:100vh;height:100vh;border:0;border-radius:0}' +
    'body.preview #pvNotes{position:absolute;right:6px;top:6px;font:600 11px Archivo,system-ui,sans-serif;padding:3px 7px;border-radius:4px;border:1px solid #22201c88;background:#fffc;color:#22201c;z-index:2}' +
    'body.preview #pvNotes[aria-pressed="true"]{background:#22201c;color:#fff}body.preview .cap{right:64px}' +
    'body.preview #pvTag{position:absolute;right:8px;bottom:8px;background:#22201cd0;color:#fff;font:600 13px Archivo,system-ui,sans-serif;padding:4px 8px;border-radius:4px}';
  document.head.appendChild(st);
  const stage = document.querySelector('.stage');
  const tag = document.createElement('div'); tag.id = 'pvTag'; tag.textContent = `Preview: ${apparatus}`;
  stage.appendChild(tag);
  // notes start hidden so they don't cover the rig; a small Notes button at the top right brings them
  // back (not remembered); the step caption stops short of it
  stage.classList.add('nonotes');
  const nb = document.createElement('button'); nb.id = 'pvNotes'; nb.type = 'button'; nb.textContent = 'Notes';
  nb.setAttribute('aria-pressed', 'false'); nb.title = 'Show or hide the step notes';
  nb.addEventListener('click', () => { const off = stage.classList.toggle('nonotes'); nb.setAttribute('aria-pressed', String(!off)); });
  stage.appendChild(nb);
}
