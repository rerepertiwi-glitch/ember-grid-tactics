// units.js — every class on the grid: four lantern keepers, four Ashen raiders.
// Silhouette, colour and verb differ per class so a glance reads the board.
export const CLASSES = {
  keeper: {
    side: 'party', name: 'Lantern Keeper', who: 'Sari, who lights the ferry',
    hp: 22, move: 4, speed: 7, range: [1, 2], dmg: 5, hit: 85,
    color: '#ffd166', dark: '#8a5a12', glyph: 'lantern',
    verb: 'Mark', blurb: 'Mark: next shot at the marked foe cannot miss and hits +4. Mend an ally instead.',
  },
  harpooner: {
    side: 'party', name: 'Harpooner', who: 'Bimo, who never learned to swim',
    hp: 26, move: 4, speed: 6, range: [1, 3], dmg: 7, hit: 80,
    color: '#4cc9f0', dark: '#14506b', glyph: 'harpoon',
    verb: 'Harpoon', blurb: 'Harpoon drags the foe 2 tiles toward Bimo — off banks, into oil, into the river shallows.',
  },
  slinger: {
    side: 'party', name: 'Oil Slinger', who: 'Tini, who bottles lamp oil and grudges',
    hp: 19, move: 5, speed: 8, range: [1, 3], dmg: 4, hit: 90,
    color: '#b8e356', dark: '#4a6414', glyph: 'flask',
    verb: 'Oil flask', blurb: 'Oil flask soaks a 3×3 patch. Soaked foes burn when fire touches them.',
  },
  archer: {
    side: 'party', name: 'Ember Archer', who: 'Raka, who shoots the 4:58 fog itself',
    hp: 18, move: 4, speed: 9, range: [2, 4], dmg: 8, hit: 78,
    color: '#ff7b54', dark: '#7c2d12', glyph: 'bow',
    verb: 'Ember arrow', blurb: 'Ember arrow ignites oil and soaked foes. Cannot shoot point-blank.',
  },
  husk: {
    side: 'foe', name: 'Ash Husk', who: 'a raider the river gave back wrong',
    hp: 16, move: 4, speed: 5, range: [1, 1], dmg: 6, hit: 75,
    color: '#9b8ea6', dark: '#3d3348', glyph: 'claw',
    verb: 'Claw', blurb: 'Claws whatever stands closest. Simple, patient, wet.',
  },
  spitter: {
    side: 'foe', name: 'Cinder Spitter', who: 'it coughs sparks and apologies',
    hp: 13, move: 3, speed: 6, range: [2, 3], dmg: 6, hit: 72,
    color: '#e05252', dark: '#5e1a1a', glyph: 'spit',
    verb: 'Cinder spit', blurb: 'Spits cinders from range and backs away from trouble.',
  },
  shade: {
    side: 'foe', name: 'Fog Shade', who: 'you hear its wet footsteps first',
    hp: 14, move: 6, speed: 10, range: [1, 1], dmg: 7, hit: 85,
    color: '#7f7fd5', dark: '#2c2c54', glyph: 'dagger',
    verb: 'Backstab', blurb: 'Fast. +4 damage when it strikes a keeper who cannot see it coming (no ally adjacent).',
  },
  brute: {
    side: 'foe', name: 'Tide Brute', who: 'the ferry bell rang for it once; it came anyway',
    hp: 34, move: 3, speed: 4, range: [1, 1], dmg: 10, hit: 70,
    color: '#c98a4b', dark: '#54330f', glyph: 'maul',
    verb: 'Maul slam', blurb: 'Slow, enormous. Its slam shakes every keeper beside the target.',
  },
};

export const PARTY_ORDER = ['keeper', 'harpooner', 'slinger', 'archer'];

let nextId = 1;
export function makeUnit(classId, x, y) {
  const c = CLASSES[classId];
  return {
    id: nextId++, classId, side: c.side, x, y,
    hp: c.hp, maxHp: c.hp, alive: true,
    marked: 0, soaked: 0, burning: 0, acted: false,
    px: x, py: y, flash: 0, shake: 0,
  };
}
export function resetUnitIds() { nextId = 1; }
