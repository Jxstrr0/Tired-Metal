// What planes are called. "Mk 3" is a design. Every plane built from it has a letter of its own, "Mk 3A", "Mk 3B", for as long
// as you own it, so two planes on two routes never share a name.
export const designName = (p) => `Mk\u00a0${p.mk || 1}`; // a space that never ends a line
export const planeName = (p) => designName(p) + letter(p.tail);

// 0 is A, 25 is Z, 26 is AA
function letter(n) {
  if (!Number.isInteger(n) || n < 0) return '';
  return (n > 25 ? letter(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
}

// The next free letter for a design: the one after the last you own
export const nextTail = (planes, mk) => Math.max(-1, ...planes.filter((p) => p.mk === mk).map((p) => p.tail ?? -1)) + 1;

// Letters for planes from a save that had none
export function nameAll(planes) {
  for (const p of planes) if (!Number.isInteger(p.tail) || p.tail < 0) p.tail = nextTail(planes, p.mk);
}

// Planes by name: "Mk 4A and 6B", or how many when there are more than `most`
export function mkNames(planes, most = 4) {
  if (planes.length > most) return `${planes.length} planes`;
  const names = [...planes].sort((a, b) => a.mk - b.mk || a.tail - b.tail).map((p, i) => (i ? planeName(p).slice(3) : planeName(p)));
  return names.join(', ').replace(/, (\w+)$/, ' and $1');
}
