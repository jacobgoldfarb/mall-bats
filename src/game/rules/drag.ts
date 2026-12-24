// A later tile can connect an earlier tile to home. Use the same order for
// preview and release so a limited budget buys the highlighted tiles first.
export function visitDrag(tiles: [number, number][], place: (x: number, y: number) => boolean) {
  const pending = tiles.slice();
  let progress = true;
  while (progress && pending.length) {
    progress = false;
    for (let i = pending.length - 1; i >= 0; i--) {
      if (!place(...pending[i])) continue;
      pending.splice(i, 1);
      progress = true;
    }
  }
  return tiles.length - pending.length;
}
