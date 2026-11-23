const VERSION = /^(\d+)\.(\d+)\.(\d+)/;

/** `installed` abaixo de `minimum` (versões x.y.z; formato desconhecido não bloqueia). */
export function isVersionBelow(installed: string, minimum: string): boolean {
  const a = VERSION.exec(installed);
  const b = VERSION.exec(minimum);
  if (!a || !b) return false;
  for (let i = 1; i <= 3; i++) {
    const x = Number(a[i]);
    const y = Number(b[i]);
    if (x !== y) return x < y;
  }
  return false;
}
