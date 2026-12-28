// Reading and writing a "tf-build" v1 payload: the designed frame the designer sends.
// A link carries it after "#d=": JSON, deflated (raw), base64url. See README.md for the format.

export async function decodeLink(hash) {
  const m = /[#&]d=([A-Za-z0-9_-]+)/.exec(hash || '');
  if (!m) return null;
  const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
  const bin = Uint8Array.from(atob(b64 + '==='.slice((b64.length + 3) % 4)), c => c.charCodeAt(0));
  const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}

export async function encodeLink(obj, base) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return base + '#d=' + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const num = v => typeof v === 'number' && isFinite(v);

// Checks the parts the viewer relies on; returns a list of problems (empty = fine).
export function validate(p) {
  const err = [];
  if (!p || p.format !== 'tf-build') return ['Not a tf-build payload (format field).'];
  if (p.version !== 1) err.push(`Version ${p.version} is newer than this viewer reads (1).`);
  const b = p.building || {};
  for (const k of ['width', 'length', 'sill']) if (!num(b[k])) err.push(`building.${k} is missing.`);
  if (!Array.isArray(p.bents) || p.bents.length < 2) err.push('At least two bents are needed.');
  (p.bents || []).forEach((bt, i) => {
    if (!num(bt.y)) err.push(`bents[${i}].y is missing.`);
    if (!Array.isArray(bt.members) || !bt.members.length) err.push(`bents[${i}] has no members.`);
    (bt.members || []).forEach((m, j) => {
      const box = ['x0', 'x1', 'u0', 'u1', 'v0', 'v1'].every(k => num(m[k]));
      const brace = Array.isArray(m.a) && Array.isArray(m.b) && num(m.t) && num(m.d);
      if (!box && !brace) err.push(`bents[${i}].members[${j}] (${m.id || m.kind}) is neither a box nor a brace.`);
    });
    if (!(bt.members || []).some(m => m.kind === 'post' && m.role === 'corner'))
      err.push(`bents[${i}] has no corner posts.`);
    if (!(bt.members || []).some(m => m.kind === 'tie')) err.push(`bents[${i}] has no tie.`);
  });
  return err;
}

export async function loadDefault() {
  const r = await fetch('data/barn-24x36.json');        // Luke's 24 x 36 frame, 3 bays (also the puzzle's)
  if (!r.ok) throw new Error('Sample design not found');
  return r.json();
}
