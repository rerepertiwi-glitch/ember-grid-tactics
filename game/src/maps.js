// maps.js — the three battlefields of the last lantern ferry, as tile strings.
// Legend: . dock/planks   , shallows (slow)   ~ deep river (blocked)
//         f reed-bed (cover)   ^ high bank (+range, +damage)   # wreck (blocked)
//         o oil slick (flammable)   * lantern post (cover, glows)
export const TILE = {
  '.': { name: 'Dock planks', cost: 1, cover: 0, high: false },
  ',': { name: 'Shallows', cost: 2, cover: 0, high: false },
  '~': { name: 'Deep river', cost: Infinity, cover: 0, high: false },
  'f': { name: 'Reed-bed', cost: 1, cover: 35, high: false },
  '^': { name: 'High bank', cost: 1, cover: 0, high: true },
  '#': { name: 'Sunken wreck', cost: Infinity, cover: 0, high: false },
  'o': { name: 'Oil slick', cost: 1, cover: 0, high: false },
  '*': { name: 'Lantern post', cost: 1, cover: 20, high: false },
};

export const MAPS = [
  {
    id: 'dock',
    name: 'Map 1 · The Ferry Dock',
    brief: '4:58 a.m. Fog takes the far bank. Hold the dock until the ferry bell rings.',
    objective: 'Defeat every Ashen raider',
    rows: [
      '..f....f..',
      '.*..,,...*',
      '....,,.f..',
      '.^..,,..^.',
      '.^..oo....',
      '....,,.#..',
      '..f.,,...f',
      '*....,,..*',
    ],
    party: [[1, 6], [2, 7], [1, 4], [2, 5]],
    foes: [
      ['husk', 8, 1], ['husk', 9, 3], ['spitter', 8, 5],
      ['husk', 7, 6], ['shade', 9, 6],
    ],
  },
  {
    id: 'market',
    name: 'Map 2 · The Sunken Market',
    brief: 'Stalls stand in black water. The oil merchants left in a hurry — their stock stayed.',
    objective: 'Defeat every Ashen raider',
    rows: [
      '.f..##..f.',
      '...o..o...',
      '..f....f..',
      ',,,.^.,,,.',
      ',,,....,,,',
      '..o.^..o..',
      '.f..**..f.',
      '....,,....',
    ],
    party: [[1, 7], [3, 7], [6, 7], [8, 7]],
    foes: [
      ['husk', 2, 1], ['spitter', 5, 1], ['husk', 7, 1], ['shade', 9, 2],
      ['brute', 5, 3], ['spitter', 0, 2],
    ],
  },
  {
    id: 'causeway',
    name: 'Map 3 · The Ashen Causeway',
    brief: 'One stone spine over the river, and the Tide walks it in single file. Make them regret the view.',
    objective: 'Defeat the Ashen Tide',
    rows: [
      '~~~....~~~',
      '~~..^^..~~',
      '~..f..f..~',
      '....oo....',
      '..^....^..',
      '~..f..f..~',
      '~~..**..~~',
      '~~~....~~~',
    ],
    party: [[4, 7], [5, 7], [3, 6], [6, 6]],
    foes: [
      ['brute', 4, 1], ['spitter', 6, 1], ['husk', 3, 3], ['husk', 6, 3],
      ['shade', 5, 2], ['spitter', 4, 0], ['husk', 5, 4],
    ],
  },
];

export function tileAt(map, x, y) {
  if (y < 0 || y >= map.rows.length || x < 0 || x >= map.rows[0].length) return null;
  return map.rows[y][x];
}
