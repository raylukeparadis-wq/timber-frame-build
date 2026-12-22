// File names and the bent/rig index (punch list item 1 and 2).
//   <size>_<what>_<rig+bent>_<YYMMDD_HHMM>.<ext>, Eastern time
//   size: width as a capital (A = 12 ft … O = 40 ft), length as a lower-case letter (a = 12 … y = 60),
//         in 2 ft steps; 24 × 36 is Gm. A size off the index falls back to 24x36 form.
//   what: D design, O one bent's order, P package
//   rig:  T tripod and struts, Q quadrants, S slide track, A axle rig, W axle rig with counterweight
//   bent: 1 front … n back; the end bents (raised by the rig) take the rig letter in capitals, the
//         inner bents (lifted off the standing bents) in lower case: A1 a2 a3 A4.
export const RIG_LETTER = { tripod: 'T', quadrant: 'Q', slide: 'S', axle: 'A', counter: 'W' };

export function sizeCode(wFt, lFt) {
  const w = Math.round(wFt), l = Math.round(lFt);
  const ok = (v, max) => v >= 12 && v <= max && v % 2 === 0;
  if (!ok(w, 40) || !ok(l, 60)) return `${w}x${l}`;
  return String.fromCharCode(65 + (w - 12) / 2) + String.fromCharCode(97 + (l - 12) / 2);
}
export const sizeOf = p => sizeCode(p.building.width / 12, p.building.length / 12);

export function bentCode(rig, i, n) {
  const L = RIG_LETTER[rig];
  if (!L) return String(i + 1);
  return (i === 0 || i === n - 1 ? L : L.toLowerCase()) + (i + 1);
}

// YYMMDD_HHMM in Eastern time
export function stamp(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: '2-digit', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}${p.month}${p.day}_${p.hour}${p.minute}`;
}

export const designName = (size, rig) => `${size}_D_${RIG_LETTER[rig] ? RIG_LETTER[rig] + '_' : ''}${stamp()}.json`;
export const orderName = (size, code) => `${size}_O_${code}_${stamp()}.json`;

export function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
