// The first built neighbour guides Pro. Keep edits and state changes on their own source.
const groups = [
  [
    'fixture.counter.wide',
    'fixture.counter',
    'fixture.kiosk.cellular',
    'fixture.kiosk.shades',
    'fixture.kiosk.charmz',
    'fixture.servicedesk',
    'fixture.checkout',
    'fixture.closedlane',
    'fixture.piecase',
  ],
  ['fixture.shelf.ebgamez', 'fixture.shelf.radiohut', 'fixture.shelf', 'fixture.bookshelf', 'fixture.rack', 'fixture.cdbin'],
  [
    'fixture.counter',
    'fixture.bench',
    'fixture.display',
    'fixture.table',
    'fixture.showsofa',
    'fixture.coffeetable',
    'fixture.booth',
    'fixture.desk',
  ],
  ['fixture.pallet', 'fixture.bench', 'fixture.boxes', 'fixture.tiles', 'fixture.dolly', 'fixture.presents', 'fixture.pegbench'],
  [
    'fixture.car',
    'fixture.shelf.radiohut',
    'fixture.toolchest',
    'fixture.fridge',
    'fixture.washer',
    'fixture.ventfan',
    'fixture.payphone',
    'fixture.mopcart',
    'fixture.files',
  ],
  ['build.arcade', 'fixture.cabinet', 'fixture.tokens', 'fixture.ddr'],
  ['build.lamp', 'build.lava_lamp', 'fixture.showlamp'],
  ['icon.goods', 'icon.parts', 'icon.cash', 'icon.food', 'icon.structure', 'icon.work', 'icon.living', 'icon.auction'],
];

export function styleNeighbours(id: string): string[] {
  // Prefer an exact match when a shared reference also belongs to a broader group.
  const group = groups.find((g) => g.includes(id)) ?? groups.find((g) => g.some((prefix) => id.startsWith(prefix + '.')));
  return group?.filter((other) => other !== id) ?? [];
}
