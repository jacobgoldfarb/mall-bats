class Heap {
  items: number[] = [];
  pri: number[] = [];
  push(item: number, p: number) {
    const a = this.items;
    const pr = this.pri;
    a.push(item);
    pr.push(p);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (pr[parent] <= pr[i]) break;
      [a[i], a[parent]] = [a[parent], a[i]];
      [pr[i], pr[parent]] = [pr[parent], pr[i]];
      i = parent;
    }
  }
  pop(): number {
    const a = this.items;
    const pr = this.pri;
    const top = a[0];
    const last = a.pop()!;
    const lp = pr.pop()!;
    if (a.length) {
      a[0] = last;
      pr[0] = lp;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && pr[l] < pr[m]) m = l;
        if (r < a.length && pr[r] < pr[m]) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        [pr[i], pr[m]] = [pr[m], pr[i]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.items.length;
  }
}

export function pathScratch(nodes: number) {
  return { gScore: new Float32Array(nodes), cameFrom: new Int32Array(nodes), visitStamp: new Uint32Array(nodes), stamp: 1 };
}

type Visit = (node: number, cost: number) => void;

export function shortestPath(path: ReturnType<typeof pathScratch>, from: number, isGoal: (node: number) => boolean,
  hx: (node: number) => number, neighbors: (node: number, visit: Visit) => void)
{
  const { gScore, cameFrom, visitStamp } = path;
  const stamp = ++path.stamp;
  const heap = new Heap();
  gScore[from] = 0;
  cameFrom[from] = -1;
  visitStamp[from] = stamp;
  heap.push(from, hx(from));
  let expanded = 0;
  while (heap.size) {
    const cur = heap.pop();
    if (isGoal(cur)) {
      const path: number[] = [];
      let c = cur;
      while (c !== -1) {
        path.push(c);
        c = cameFrom[c];
      }
      return path.reverse();
    }
    if (++expanded > 6000) return null;
    const g = gScore[cur];
    const tryNode = (nn: number, cost: number) => {
      const ng = g + cost;
      if (visitStamp[nn] === stamp && gScore[nn] <= ng) return;
      visitStamp[nn] = stamp;
      gScore[nn] = ng;
      cameFrom[nn] = cur;
      heap.push(nn, ng + hx(nn));
    };
    neighbors(cur, tryNode);
  }
  return null;
}
