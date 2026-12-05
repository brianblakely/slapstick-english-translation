export const CONSOLE_EQUIPMENT_ICON_REFERENCE_URL =
  "https://www.thesupersnes.tv/compendium/robotrek/equipment/";

// Hand-drawn, one-bit pictograms for the 13 equipment families. Each is drawn
// from the family's level-1 item sprite. The status and catalog screens show
// an item's sprite on the same screen as its glyph, so a glyph keeps that
// sprite's pose and the feature that identifies it. Draw within columns 0-6
// and rows 0-6 of each 8x8 cell, leaving the bottom row and right column blank
// so each icon shares the menu font's capital height and baseline.
//
// The console palettes give a glyph one ink color, so tone cannot separate its
// parts the way the sprites do:
// - A blade keeps its full width down to the guard. Narrowing it to a
//   one-pixel neck there, as two-tone icons do, reads as a chip out of the
//   blade.
// - SWORD, BLADE, and HAMMER each mirror exactly about their own diagonal.
//   Only odd widths can do that, so the blades are three pixels wide and the
//   guards, the grips, and HAMMER's handle are one. AXE is not symmetric, and
//   its handle is two pixels wide like the font's diagonal strokes.
// - STONE, SHIELD, and PACK mirror exactly about column 3.
// - Keep the small interior details, such as LASER's lens and BOMB's
//   highlight. They are what make those shapes read as objects rather than
//   blobs.
//
// SWORD points to the upper right over a narrow guard. BLADE points to the
// upper left over a guard as wide as the cell allows, because the wide cross
// handle is what sets its sprite apart from the sword's. AXE and HAMMER run
// from the lower left to the upper right, and HAMMER's head is a slanted block
// centered on its handle. STONE is the upright mallet: two heavy end caps
// joined by a thinner bar. PUNCH is a glove, and BLOW is a shorter glove over
// a nozzle and a three-tongued jet. SHOT and LASER aim left, SHIELD keeps its
// border, and BOOTS point left. Two sprites do not survive the reduction, so
// those glyphs are the plainest picture of the family instead: BOMB is a round
// fused bomb rather than a ball on a stand, and PACK is a bag with a handle.
//
// The glyph is often all that separates two families. Metal Sword and Metal
// Axe both display as METAL, and Heavy Stone and Heavy Shield as HEAVY, so
// keep every silhouette distinct from the others and from the font's letters.
// SHIELD stays hollow for that reason: filled in, it is too close to STONE.
// The names here follow the translated item families; the source calls STONE
// "Celtis" and uses Empty Pack as the first PACK sprite.
export const CONSOLE_EQUIPMENT_ICONS = Object.freeze({
  SWORD: {
    code: 0x3b,
    referenceItem: "Sword 1",
    pixels: [
      ".....##.",
      "....###.",
      "...###..",
      ".####...",
      "..##....",
      ".#.#....",
      "#.......",
      "........",
    ],
  },
  AXE: {
    code: 0x3c,
    referenceItem: "Axe 1",
    pixels: [
      ".###....",
      "####.##.",
      "######..",
      "#.###...",
      "..##....",
      ".##.....",
      "##......",
      "........",
    ],
  },
  BLADE: {
    code: 0x3d,
    referenceItem: "Blade 1",
    pixels: [
      "##......",
      "###.....",
      ".###..#.",
      "..####..",
      "...##...",
      "...#.#..",
      "..#...#.",
      "........",
    ],
  },
  HAMMER: {
    code: 0x3e,
    referenceItem: "Hammer 1",
    pixels: [
      "..###...",
      "..####..",
      "...####.",
      "...####.",
      "..#..##.",
      ".#......",
      "#.......",
      "........",
    ],
  },
  STONE: {
    code: 0x3f,
    referenceItem: "Celtis 1",
    pixels: [
      "##...##.",
      "#######.",
      "#######.",
      "##.#.##.",
      "...#....",
      "...#....",
      "...#....",
      "........",
    ],
  },
  PUNCH: {
    code: 0x40,
    referenceItem: "Punch 1",
    pixels: [
      ".###....",
      "#####...",
      "#####.#.",
      "#####.#.",
      "#######.",
      ".#####..",
      ".#####..",
      "........",
    ],
  },
  BLOW: {
    code: 0x41,
    referenceItem: "Blow 1",
    pixels: [
      ".###....",
      "#####.#.",
      "#####.#.",
      "#######.",
      ".#####..",
      "..###...",
      ".#.#.#..",
      "........",
    ],
  },
  SHOT: {
    code: 0x42,
    referenceItem: "Shot 1",
    pixels: [
      "#######.",
      "#######.",
      ".#.###..",
      "...###..",
      "....###.",
      "....###.",
      "....###.",
      "........",
    ],
  },
  LASER: {
    code: 0x43,
    referenceItem: "Laser 1",
    pixels: [
      ".##.....",
      "#.##....",
      "#######.",
      "#######.",
      ".##.###.",
      "....###.",
      "....###.",
      "........",
    ],
  },
  BOMB: {
    code: 0x44,
    referenceItem: "Bomb 1",
    pixels: [
      "....#.#.",
      "...#....",
      "..###...",
      ".#.###..",
      ".#####..",
      ".#####..",
      "..###...",
      "........",
    ],
  },
  SHIELD: {
    code: 0x45,
    referenceItem: "Shield 1",
    pixels: [
      "#######.",
      "##...##.",
      "##...##.",
      "##...##.",
      ".##.##..",
      "..###...",
      "...#....",
      "........",
    ],
  },
  PACK: {
    code: 0x46,
    referenceItem: "Empty Pack",
    pixels: [
      "..###...",
      ".#...#..",
      "#######.",
      "#######.",
      "#.....#.",
      "#######.",
      ".#####..",
      "........",
    ],
  },
  BOOTS: {
    code: 0x47,
    referenceItem: "Boots 1",
    pixels: [
      "....###.",
      "....###.",
      "....###.",
      "...####.",
      ".######.",
      "#######.",
      "###.###.",
      "........",
    ],
  },
});

export const EQUIPMENT_ICON_BY_OFFSET = new Map([
  ...iconRange("SWORD", ["01F8B3", "01F8BD", "01F8C8", "01F8D2"]),
  ...iconRange("AXE", ["01F8DD", "01F8E6", "01F8F0"]),
  ...iconRange("BLADE", ["01F8F9", "01F904", "01F911", "01F91D"]),
  ...iconRange("HAMMER", ["01F928", "01F933", "01F93D"]),
  ...iconRange("STONE", ["01F947", "01F951", "01F95B"]),
  ...iconRange("PUNCH", ["01F965", "01F971", "01F97C"]),
  ...iconRange("BLOW", ["01F986", "01F990", "01F99B"]),
  ...iconRange("SHOT", ["01F9A5", "01F9AF", "01F9B8"]),
  ...iconRange("LASER", ["01F9C3", "01F9CD", "01F9D8"]),
  ...iconRange("BOMB", ["01F9E3", "01F9ED", "01F9F8", "01FA02"]),
  ...iconRange("SHIELD", ["01FA0C", "01FA17", "01FA23", "01FA2D", "01FA37"]),
  ...iconRange("PACK", ["01FA42", "01FA4E", "01FA59", "01FA64", "01FA6F", "01FA79"]),
  ...iconRange("BOOTS", ["01FA83", "01FA8D", "01FA98", "01FAA3", "01FAAD", "01FAB7"]),
]);

// Console TBL commands need an item-indexed pointer table to render the type
// glyph separately from the translated name. Keep it at the beginning of the
// first WRAM-mirrored expansion bank, immediately below relocated text.
export const CONSOLE_EQUIPMENT_ICON_TABLE = Object.freeze({
  pcOffset: 0x188000,
  snesAddress: 0x988000,
  entryCount: 0x100,
});

export const EQUIPMENT_ICON_BY_ITEM_ID = new Map(
  [...EQUIPMENT_ICON_BY_OFFSET.values()].map((family, index) => [index + 1, family]),
);

export function createConsoleEquipmentIconTable() {
  const { snesAddress, entryCount } = CONSOLE_EQUIPMENT_ICON_TABLE;
  const tableLength = entryCount * 2;
  const tableAddress = snesAddress & 0xffff;
  const emptyStringAddress = tableAddress + tableLength;
  const families = Object.keys(CONSOLE_EQUIPMENT_ICONS);
  const familyStringAddress = new Map(
    families.map((family, index) => [family, emptyStringAddress + 1 + index * 2]),
  );
  const data = Buffer.alloc(tableLength + 1 + families.length * 2);

  for (let itemId = 0; itemId < entryCount; itemId += 1) {
    data.writeUInt16LE(emptyStringAddress, itemId * 2);
  }
  for (const [itemId, family] of EQUIPMENT_ICON_BY_ITEM_ID) {
    data.writeUInt16LE(familyStringAddress.get(family), itemId * 2);
  }
  for (const [index, family] of families.entries()) {
    data[tableLength + 1 + index * 2] = CONSOLE_EQUIPMENT_ICONS[family].code;
  }

  return data;
}

export function consoleEquipmentIcon(name) {
  return CONSOLE_EQUIPMENT_ICONS[name.toUpperCase()];
}

function iconRange(name, offsets) {
  return offsets.map((offset) => [offset, name]);
}
