#!/usr/bin/env node

import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import {
  CONSOLE_EQUIPMENT_ICONS,
  CONSOLE_EQUIPMENT_ICON_TABLE,
  EQUIPMENT_ICON_BY_ITEM_ID,
  EQUIPMENT_ICON_BY_OFFSET,
  consoleEquipmentIcon,
  createConsoleEquipmentIconTable,
} from "./console-icons.mjs";

const SOURCE_SHA256 = "08144ea1ce3cf6ab107837278d308e4e859574a047a2ee8eb456f7900ad4be21";
const SOURCE_SIZE = 0x180000;
const TARGET_SIZE = 0x200000;
const HEADER_OFFSET = 0xffc0;
// Only the upper 32 KiB of each expanded HiROM file bank is used for text.
// It can be addressed through banks 98-9F, whose lower halves retain the SNES
// WRAM/I/O mirrors required by the stock text interpreters. Banks D8-DF expose
// ROM in their lower halves and therefore cannot safely serve as the data bank.
const EXPANSION_START = 0x188400;
const CONSOLE_EQUIPMENT_LABEL_TABLE = Object.freeze({
  pcOffset: 0x1f8000,
  snesAddress: 0x9f8000,
  entryCount: 0x100,
  slotLength: 0x400,
  nameColumns: 8,
});
const DIALOG_REDIRECT = 0xcf;
const CONSOLE_REDIRECT = 0x0c;
const DIALOG_JUMP = 0xd3;
const DIALOG_RETURN = 0xcc;
const CONSOLE_REDIRECT_ROUTINE = 0x180000;
const DIALOG_REDIRECT_ROUTINE = 0x180020;
const CONSOLE_STR_OPERAND_ROUTINE = 0x180040;
const CONSOLE_SELECTOR_START = 0xe9d6;
const CONSOLE_SELECTOR_END = 0xe9ea;
const BATTLE_UI_BITMAP_START = 0x132d06;
const BATTLE_UI_BITMAP_END = 0x133a98;
const BATTLE_UI_BITMAP_SHA256 = "1f91c329ff1927c21e9ea7b80161bacc068330c4ba0a7a0260fc961afb86cedc";
const BATTLE_MISS_TILE_OFFSET = 0x0540;
const CONSOLE_FONT_BITMAP_START = 0x12873d;
const CONSOLE_FONT_BITMAP_END = 0x128fb7;
const CONSOLE_FONT_BITMAP_SHA256 = "572beac31b489e75d71845c55164b4e61ef18187ed7226074110a9c483a6742e";
const MENU_EXIT_ICON_PATH = path.resolve("assets/graphics/robotrek-exit-icon.json");
const MENU_EXIT_TILE_OFFSETS = [0x0cb090, 0x0cb0b0, 0x0cb290, 0x0cb2b0];
const MENU_EXIT_SOURCE_SHA256 = "6a9ce56c253e94fef091c9fab2194f8d1d56136bba16f2f252837395e1bbd2d3";
const MENU_EXIT_TARGET_SHA256 = "e9af3bd2c4a30734dad808fffc6a25da82e84c198d661a865317caf95aae45ed";
const RUST_OFF_ICON_PATH = path.resolve("assets/graphics/rust-off-icon.json");
// Four-tile sprite beside "Use on which robot?": top-left, top-right,
// bottom-left, bottom-right.
const RUST_OFF_SPRITE_TILE_OFFSETS = [0x168000, 0x168020, 0x168200, 0x168220];
// The item sheet behind the item screen, the status screen's ideas grid, and
// the Invention Machine's catalog. Its tilemaps draw the top-right tile as the
// mirrored top-left, so that sheet has only these three tiles.
const RUST_OFF_MENU_TILE_OFFSETS = [0x0cab10, 0x0cad10, 0x0cad30];
const RUST_OFF_SPRITE_SOURCE_SHA256 = "97ff7540f814f4449732da23ea59ed249807f83946abaf7c29f87a94b4b0f08f";
const RUST_OFF_MENU_SOURCE_SHA256 = "ee9f1ab5dcff863fdb65279ba886b4d59bf58f3c949404a2764e4ac276c9e54e";
const RUST_OFF_LABEL_TARGET_SHA256 = "f64f2eff455ae73ea47b403d67b988c1c511160fabc9c105621037f26fe2c8a2";
const SCRAP_ICONS_PATH = path.resolve("assets/graphics/scrap-number-icons.json");
// The item sheet: 256 uncompressed 4bpp tiles, 16 per row, which the menus
// load as background tiles $100-$1FF. Each 16x16 item icon is four of them.
const ITEM_SHEET_START = 0x0c9310;
const ITEM_SHEET_FIRST_TILE = 0x100;
// Scrap A, Scrap B, and Scrap 1-10 are items 102-113. All twelve draw this
// one icon (top-left, top-right, bottom-left, bottom-right) in palette 6 with
// priority.
const SCRAP_FIRST_ITEM_ID = 102;
const SCRAP_ICON_SHEET_TILES = [0xae, 0xaf, 0xbe, 0xbf];
const SCRAP_ICON_ATTRIBUTES = 0x3800;
const SCRAP_ICON_SOURCE_SHA256 = "44e0b20b3761c33a2837116478c1ee3a60eee6ed99c795221289cf9ea9ccd6e0";
// The last three icon cells of the sheet's fourth icon row are blank and no
// item draws them. Each tile takes one scrap's numbered bottom-right corner.
const SCRAP_NUMBER_SHEET_TILES = [
  0x6a, 0x6b, 0x6c, 0x6d, 0x6e, 0x6f,
  0x7a, 0x7b, 0x7c, 0x7d, 0x7e, 0x7f,
];
const SCRAP_NUMBER_TILES_TARGET_SHA256 = "35fbe12d54a78e24abc7c3da3f4797cc94c96ed85b56f31e4c9da2a1ba5ca7b5";
// One four-word tilemap per item ID, Quintet LZ compressed. Map 0's resource
// header at 0x0C80AE loads it to $7E:3000; that header holds the stream's
// only pointer.
const ITEM_ICON_TILEMAPS_START = 0x0103ba;
const ITEM_ICON_TILEMAPS_END = 0x010770;
const ITEM_ICON_TILEMAPS_SHA256 = "7c973726e3b450d2fd5add4bc9e5d82a3d858ff48d6c0e1f20dbc9af2c7d9d42";
const ITEM_ICON_TILEMAPS_POINTER = 0x0c80b2;
// Twelve distinct scrap tilemaps compress 21 bytes past the stock slot, so
// the stream moves to the lower, non-text half of expanded bank D8.
const ITEM_ICON_TILEMAPS_TARGET = 0x180100;
const ITEM_ICON_TILEMAPS_SLOT_LENGTH = 0x400;
// The ending's sprite sheet: 256 4bpp tiles, 16 per row, Quintet LZ
// compressed. Its sprites are 16x16 cells of four tiles. It holds the rainbow
// THE END card shown before the credits and the cyan おしまい ("the end") that
// stays on screen after them.
const ENDING_SHEET_START = 0x1246b5;
const ENDING_SHEET_END = 0x1256de;
const ENDING_SHEET_SHA256 = "ddcf076de67340be8d35224b896dac2c6957ee1ed541434c818e76a10db35e24";
// Top-left tiles of the card's E, N, and D cells and of the four kana cells.
const ENDING_CARD_LETTER_CELLS = [0x86, 0x8a, 0x8c];
const ENDING_KANA_CELLS = [0x8e, 0xa0, 0xa2, 0xa4];
// Card color index to kana palette index: 0 is transparent, 1-8 are the
// card's gradient, and 9 and A are its two edge tones.
const ENDING_CARD_TO_KANA_COLORS = "08888888812";
const ENDING_END_CELLS_TARGET_SHA256 = "18c62891cafc27b8d110054b6af2cb67e0debecfb700550516a48c5b3b57de47";
// The sheet's animations, also Quintet LZ compressed. Animation 6 draws the
// kana, and its one frame is the last in the data.
const ENDING_ANIMATIONS_START = 0x16648d;
const ENDING_ANIMATIONS_END = 0x1666aa;
const ENDING_ANIMATIONS_SHA256 = "f03e5e8fae050d4e59652cfbade3057ae0eb1d7a67121599b1587a8ab28d142b";
const ENDING_KANA_ANIMATION = 6;
const DIALOG_BASE_MODE_COMMANDS = new Set(["NAM", "TBL", "NUM", "STR", "DEC", "TPL", "E2"]);
// Two-byte glyphs kept from the stock 12-pixel sheet: two blank spacer cells,
// and the equipment "Lv" mark with its 1-9 numerals.
const DIALOG_WIDE_GLYPHS = new Map([
  ["▌", 0x06], ["▐", 0x07], ["Ł", 0x29],
  ["Ⅰ", 0x90], ["Ⅱ", 0x91], ["Ⅲ", 0x92], ["Ⅳ", 0x93], ["Ⅴ", 0x94],
  ["Ⅵ", 0x95], ["Ⅶ", 0x96], ["Ⅷ", 0x97], ["Ⅸ", 0x2a],
]);
const DIALOG_FONT_PATH = path.resolve("assets/fonts/spleen-8x16.json");
const DIALOG_FONT_SOURCE_SHA256 = "4a3d97ee61a8c86a7525d8c723cb8a14081f395cd2feb4227ba5e3baf0629bae";
const DIALOG_FONT_SUBSET_SHA256 = "c4158e0935f0648b26185a47012d0c82d62a625b4ec26980773a2441879bac63";
const MENU_FONT_PATH = path.resolve("assets/fonts/menu-font-8x8.json");
const MENU_FONT_SOURCE_SHA256 = "034c77f1f05ec89421e4a63f0e3a4ca1ecf852cc6d2bf611f126f275728e017d";
const MENU_FONT_SUBSET_SHA256 = "ef615e9dabe016d835a4a10fe328d972df164521c1cf6b97d1dec68f827aca1b";
// Battle-menu equipment levels are single-tile "L1"-"L9" ligatures.
const CONSOLE_LEVEL_LIGATURE_CODES = [0x90, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98];
const INLINE_CONSOLE_OFFSETS = new Set([
  0x01eb23, // main-menu robot 1 row, nested through STR
  0x01eb52, // main-menu robot 2 row, nested through STR
  0x01eb81, // main-menu robot 3 row, nested through STR
  0x01f109, // robot 1 equipment summary, nested through STR
  0x01f150, // robot 2 equipment summary, nested through STR
  0x01f197, // robot 3 equipment summary, nested through STR
  0x01f277, // shared robot stat panel, nested through STR
  0x01f2ac, // shared combo panel, nested through STR
  0x01f2c7, // robot 1 point-allocation values
  0x01f300, // robot 2 point-allocation values
  0x01f339, // robot 3 point-allocation values
  0x01f372, // robot point-allocation panel, nested through STR
  0x01f3e7, // robot 1 combo panel, nested through STR
  0x01f422, // robot 2 combo panel, nested through STR
  0x01f45d, // robot 3 combo panel, nested through STR
  0x01f498, // robot Program panel, nested through STR
]);
let crcTable = null;

const DIALOG_COMMANDS = {
  END: [0xc0, [], true],
  POS: [0xc1, ["Byte", "Byte"]],
  NAM: [0xc2, ["Byte"]],
  PAL: [0xc3, ["Byte"]],
  PGE: [0xc4, []],
  TBL: [0xc5, ["Offset", "Offset"]],
  NUM: [0xc6, ["Byte", "Word"]],
  BOX: [0xc7, ["Byte", "Byte", "Byte"]],
  DES: [0xc8, []],
  PAU: [0xc9, ["Byte"]],
  CA: [0xca, []],
  CB: [0xcb, []],
  TER: [0xcc, [], true],
  N: [0xcd, []],
  SKP: [0xce, ["Byte"]],
  STR: [0xcf, ["Address"]],
  CLR: [0xd0, []],
  FIN: [0xd1, []],
  WAI: [0xd2, []],
  JMP: [0xd3, ["Offset"], true],
  SFX: [0xd6, ["Byte"]],
  DEF: [0xd7, []],
  DF2: [0xd8, []],
  DFT: [0xd9, []],
  DF4: [0xda, []],
  DF5: [0xdb, []],
  DLY: [0xdc, ["Byte"]],
  DD: [0xdd, []],
  NXT: [0xde, [], true],
  DEC: [0xdf, ["Byte", "Byte", "Word"]],
  TPL: [0xe0, ["Byte"]],
  ESC: [0xe1, [], true],
  E2: [0xe2, ["Word"]],
  E3: [0xe3, ["Byte"]],
};

const CONSOLE_COMMANDS = {
  NUL: [0x00, [], true],
  POS: [0x01, ["Word"]],
  STR: [0x02, ["Address"]],
  PAL: [0x03, ["Byte"]],
  TBL: [0x04, ["Address", "Offset"]],
  NUM: [0x05, ["Byte", "Offset"]],
  DEC: [0x06, ["Byte", "Byte", "Offset"]],
  BOX: [0x07, ["Byte", "Byte", "Word"]],
  "08": [0x08, ["Word"]],
  FIL: [0x09, ["Byte", "Offset"]],
  "0A": [0x0a, ["Binary"]],
  "0B": [0x0b, ["Byte"]],
  "0C": [0x0c, []],
  N: [0x0d, []],
  "0E": [0x0e, []],
};

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const valueAfter = (flag, fallback) => {
  const index = args.indexOf(flag);
  return index === -1 ? fallback : args[index + 1];
};

const sourceFilename = path.resolve(valueAfter("--rom", "roms/Slap Stick (Japan).sfc"));
const scriptDirectory = path.resolve(valueAfter("--script-dir", "translation/script"));
const outputDirectory = path.resolve(valueAfter("--output-dir", "dist"));
const allowIncomplete = hasFlag("--allow-incomplete");
const checkOnly = hasFlag("--check");
const romOutput = valueAfter("--rom-output", null);

const dialogFont = JSON.parse(await readFile(DIALOG_FONT_PATH, "utf8"));
validateDialogFont(dialogFont);
const menuFont = JSON.parse(await readFile(MENU_FONT_PATH, "utf8"));
validateMenuFont(menuFont);
const menuExitIcon = JSON.parse(await readFile(MENU_EXIT_ICON_PATH, "utf8"));
const rustOffIcon = JSON.parse(await readFile(RUST_OFF_ICON_PATH, "utf8"));
const scrapIcons = JSON.parse(await readFile(SCRAP_ICONS_PATH, "utf8"));
const sourceRom = await readFile(sourceFilename);
if (sourceRom.length !== SOURCE_SIZE) {
  throw new Error(`Expected a ${SOURCE_SIZE}-byte unheadered ROM, got ${sourceRom.length} bytes`);
}

const sourceHash = sha256(sourceRom);
if (sourceHash !== SOURCE_SHA256) {
  throw new Error(`Wrong source ROM. Expected SHA-256 ${SOURCE_SHA256}, got ${sourceHash}`);
}

assertEnglishPeriodEncoding();
assertDynamicTextEncoding();

const scriptFiles = (await readdir(scriptDirectory))
  .filter((filename) => filename.endsWith(".json"))
  .sort();
const entries = [];
for (const filename of scriptFiles) {
  const contents = JSON.parse(await readFile(path.join(scriptDirectory, filename), "utf8"));
  for (const entry of contents) entries.push({ ...entry, filename });
}
entries.sort((left, right) => hex(left.offset) - hex(right.offset));

const untranslated = entries.filter((entry) => entry.source !== "" && entry.translation === "");
if (untranslated.length && !allowIncomplete) {
  const sample = untranslated.slice(0, 8).map((entry) => entry.offset).join(", ");
  throw new Error(`${untranslated.length} strings remain untranslated (first: ${sample})`);
}

const targetRom = Buffer.alloc(TARGET_SIZE, 0xff);
sourceRom.copy(targetRom);

const changedEntries = entries.filter(
  (entry) => entry.translation !== "" && entry.translation !== entry.source,
);
const freeByBank = new Map();
const candidates = [];
const shortEntries = [];

for (const entry of changedEntries) {
  // A handful of strings are preceded by runtime-filled display buffers. In
  // those cases, keep the buffer intact and redirect from the first real text
  // command instead of from the extracted label. The same applies to strings
  // the game enters past their first command: the stub goes where the game
  // starts reading, and the skipped command stays in front of it, so a call at
  // the label still runs that command and then reads the stub.
  const offset = entry.patchOffset ? hex(entry.patchOffset) : hex(entry.offset);
  const originalLength = entry.kind === "dialog"
    ? scanDialogLength(sourceRom, offset)
    : scanConsoleLength(sourceRom, offset);
  const bytes = entry.kind === "dialog"
    ? encodeDialog(entry.translation)
    : encodeConsole(entry.translation);

  // These strings either contain nested STR calls or are themselves reached
  // through STR. They were pinned here because relocating them dropped their
  // nested text and corrupted later menus. The cause was console STR reading
  // its pointer from the wrong bank, which installInterpreterHooks now fixes,
  // but each string still fits its stock slot, so it stays there.
  if (entry.kind === "console" && INLINE_CONSOLE_OFFSETS.has(offset)) {
    if (bytes.length > originalLength) {
      throw new Error(
        `Inline console string ${entry.offset} needs ${bytes.length} bytes but has ${originalLength}`,
      );
    }
    bytes.copy(targetRom, offset);
    targetRom.fill(0x00, offset + bytes.length, offset + originalLength);
    continue;
  }
  const sourceStubLength = entry.kind === "dialog" ? 5 : 4;

  if (originalLength < sourceStubLength) {
    // Too short for a redirect stub. A console string that still fits, such
    // as the empty level-0 entry of the equipment level table, stays in place.
    if (entry.kind === "console" && bytes.length <= originalLength) {
      bytes.copy(targetRom, offset);
      targetRom.fill(0x00, offset + bytes.length, offset + originalLength);
      continue;
    }
    shortEntries.push({ ...entry, offset, originalLength, bytes });
    continue;
  }

  const bank = offset >>> 16;
  if (originalLength > sourceStubLength) {
    addGap(freeByBank, bank, {
      start: offset + sourceStubLength,
      length: originalLength - sourceStubLength,
    });
  }

  if (entry.kind === "dialog" && entry.translation.includes("[STR:")) {
    throw new Error(`Translated dialog ${entry.offset} still uses STR; inline its translated text`);
  }
  if (entry.kind === "dialog" && entry.translation.includes("[JMP:")) {
    throw new Error(`Translated dialog ${entry.offset} still uses JMP; inline its translated text`);
  }

  const tableBank = entry.kind === "dialog" ? dialogTableBank(entry) : null;
  candidates.push({
    ...entry,
    offset,
    originalLength,
    bytes,
    bank: tableBank ?? bank,
    terminator: entry.kind === "dialog" ? dialogTerminator(bytes, entry.offset) : null,
    mustStayInBank: tableBank !== null,
  });
}

const jumpEntries = shortEntries.filter(
  (entry) => entry.kind === "dialog" && entry.originalLength === 4,
);
for (const entry of jumpEntries) {
  const bank = entry.offset >>> 16;
  const tableBank = dialogTableBank(entry);
  if (tableBank !== null && tableBank !== bank) {
    throw new Error(`Four-byte dialog ${entry.offset.toString(16)} cannot jump to bank ${tableBank.toString(16)} for TBL`);
  }
  candidates.push({
    ...entry,
    bank,
    terminator: dialogTerminator(entry.bytes, entry.offset),
    mustStayInBank: true,
    jumpStub: true,
  });
}

const pointerEntries = shortEntries.filter((entry) => entry.offset === 0x01e604);
const unsupportedShortEntries = shortEntries.filter(
  (entry) => entry.originalLength !== 4 && entry.offset !== 0x01e604,
);
if (unsupportedShortEntries.length) {
  const details = unsupportedShortEntries
    .map((entry) => `${entry.offset.toString(16)} (${entry.originalLength})`)
    .join(", ");
  throw new Error(`No short-string redirect is defined for: ${details}`);
}

if (pointerEntries.length > 1) throw new Error("Duplicate Orb string entries");
if (pointerEntries.length) {
  const entry = pointerEntries[0];
  const pointerTableOffset = 0x01e304;
  if (sourceRom.readUInt16LE(pointerTableOffset) !== 0xe604) {
    throw new Error("Unexpected Orb pointer table contents at 0x01E304");
  }
  candidates.push({
    ...entry,
    bank: 0x01,
    terminator: dialogTerminator(entry.bytes, entry.offset),
    mustStayInBank: true,
    pointerTableOffset,
  });
}

let expansionCursor = EXPANSION_START;
const placements = new Map();
const orderedCandidates = [...candidates].sort((left, right) => {
  if (left.mustStayInBank !== right.mustStayInBank) return left.mustStayInBank ? -1 : 1;
  return right.bytes.length - left.bytes.length;
});

for (const candidate of orderedCandidates) {
  const bankGaps = freeByBank.get(candidate.bank) ?? [];
  let placement = takeBestFit(bankGaps, candidate.bytes.length);

  if (placement === null && candidate.mustStayInBank) {
    const fragments = allocateDialogFragments(bankGaps, candidate.bytes, candidate.bank);
    if (!fragments) {
      throw new Error(
        `Bank ${candidate.bank.toString(16)} lacks fragmented space for ${candidate.bytes.length}-byte string ${candidate.offset.toString(16)}`,
      );
    }
    placements.set(candidate.offset, { first: fragments[0].offset, fragments });
    continue;
  }

  if (placement === null) {
    expansionCursor = placeWithoutCrossingBank(expansionCursor, candidate.bytes.length);
    placement = expansionCursor;
    expansionCursor += candidate.bytes.length;
    if (expansionCursor > TARGET_SIZE) throw new Error("English script exceeds the 2 MiB target ROM");
  }

  placements.set(candidate.offset, {
    first: placement,
    fragments: [{ offset: placement, bytes: candidate.bytes }],
  });
}

for (const candidate of candidates) {
  const placement = placements.get(candidate.offset);
  const hasRecursiveSourceRedirect = candidate.kind === "dialog"
    && candidate.pointerTableOffset === undefined
    && !candidate.jumpStub;
  // Nested payloads return with TER; the original semantic terminator (END,
  // NXT, and so on) runs only after the outermost redirect restores DB and Y.
  const neutralizePayloadTerminator = hasRecursiveSourceRedirect
    || placement.fragments.length > 1;

  for (let index = 0; index < placement.fragments.length; index += 1) {
    const fragment = placement.fragments[index];
    fragment.bytes.copy(targetRom, fragment.offset);
    if (index + 1 === placement.fragments.length && neutralizePayloadTerminator) {
      targetRom[fragment.offset + fragment.bytes.length - 1] = DIALOG_RETURN;
    }
    if (index + 1 < placement.fragments.length) {
      const nextPointer = romPointer(placement.fragments[index + 1].offset);
      Buffer.from([
        DIALOG_REDIRECT,
        nextPointer.address & 0xff,
        nextPointer.address >>> 8,
        nextPointer.bank,
      ]).copy(targetRom, fragment.offset + fragment.bytes.length);
      const isOutermostTail = !hasRecursiveSourceRedirect && index === 0;
      targetRom[fragment.offset + fragment.bytes.length + 4] = isOutermostTail
        ? candidate.terminator
        : DIALOG_RETURN;
    }
  }

  const pointer = romPointer(placement.first);
  if (candidate.pointerTableOffset !== undefined) {
    targetRom.writeUInt16LE(pointer.address, candidate.pointerTableOffset);
    continue;
  }
  if (candidate.jumpStub) {
    Buffer.from([
      DIALOG_JUMP,
      pointer.address & 0xff,
      pointer.address >>> 8,
    ]).copy(targetRom, candidate.offset);
    continue;
  }
  const stub = Buffer.from([
    candidate.kind === "dialog" ? DIALOG_REDIRECT : CONSOLE_REDIRECT,
    pointer.address & 0xff,
    pointer.address >>> 8,
    pointer.bank,
  ]);

  stub.copy(targetRom, candidate.offset);
  if (candidate.kind === "dialog") targetRom[candidate.offset + 4] = candidate.terminator;
}

installDialogFont(targetRom, dialogFont);
installBattleMissGlyphs(targetRom);
installConsoleFont(targetRom);
installMenuExitIcon(targetRom, menuExitIcon);
installRustOffIcon(targetRom, rustOffIcon);
installScrapNumberIcons(targetRom, scrapIcons);
installEndingLettering(targetRom);
installConsoleEquipmentIconTable(targetRom);
installConsoleEquipmentLabelTable(targetRom);
installInterpreterHooks(targetRom);
installDialogPaletteHandler(targetRom);
installConsoleSelectorMirrors(targetRom);
installRuntimeDefaults(targetRom);
installMenuLayoutFixes(targetRom);
writeHeader(targetRom);

const targetHash = sha256(targetRom);
const ipsPatch = createIps(sourceRom, targetRom);
const bpsPatch = createBps(sourceRom, targetRom);

if (!applyIps(sourceRom, ipsPatch).equals(targetRom)) throw new Error("Internal IPS verification failed");
if (!applyBps(sourceRom, bpsPatch).equals(targetRom)) throw new Error("Internal BPS verification failed");
validateRom(targetRom);

const manifest = {
  title: "Slap Stick English Translation",
  source: {
    filename: "Slap Stick (Japan).sfc",
    size: sourceRom.length,
    sha256: sourceHash,
  },
  target: {
    size: targetRom.length,
    sha256: targetHash,
    checksum: targetRom.readUInt16LE(0xffde).toString(16).toUpperCase().padStart(4, "0"),
  },
  script: {
    total: entries.length,
    translated: entries.length - untranslated.length,
    changed: changedEntries.length,
    untranslated: untranslated.length,
  },
  patches: {
    bps: { size: bpsPatch.length, sha256: sha256(bpsPatch) },
    ips: { size: ipsPatch.length, sha256: sha256(ipsPatch) },
  },
};

if (!checkOnly) {
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, "Slap Stick (Japan) [EN].bps"), bpsPatch);
  await writeFile(path.join(outputDirectory, "Slap Stick (Japan) [EN].ips"), ipsPatch);
  await writeFile(path.join(outputDirectory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  if (romOutput) await writeFile(path.resolve(romOutput), targetRom);
}

console.log(JSON.stringify(manifest, null, 2));

function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

function hex(value) {
  return typeof value === "number" ? value : Number.parseInt(value, 16);
}

function addGap(gapsByBank, bank, gap) {
  if (!gapsByBank.has(bank)) gapsByBank.set(bank, []);
  gapsByBank.get(bank).push(gap);
}

function takeBestFit(gaps, size) {
  let bestIndex = -1;
  for (let index = 0; index < gaps.length; index += 1) {
    if (gaps[index].length < size) continue;
    if (bestIndex === -1 || gaps[index].length < gaps[bestIndex].length) bestIndex = index;
  }
  if (bestIndex === -1) return null;
  const result = gaps[bestIndex].start;
  gaps[bestIndex].start += size;
  gaps[bestIndex].length -= size;
  if (gaps[bestIndex].length === 0) gaps.splice(bestIndex, 1);
  return result;
}

function allocateDialogFragments(gaps, bytes, bank) {
  const workingGaps = gaps.map((gap) => ({ ...gap }));
  const fragments = [];
  let byteOffset = 0;

  while (byteOffset < bytes.length) {
    const remaining = bytes.length - byteOffset;
    const finalOffset = takeBestFit(workingGaps, remaining);
    if (finalOffset !== null) {
      fragments.push({ offset: finalOffset, bytes: bytes.subarray(byteOffset) });
      byteOffset = bytes.length;
      break;
    }

    let largestIndex = -1;
    for (let index = 0; index < workingGaps.length; index += 1) {
      if (workingGaps[index].length < 6) continue;
      if (largestIndex === -1 || workingGaps[index].length > workingGaps[largestIndex].length) {
        largestIndex = index;
      }
    }
    if (largestIndex === -1) return null;

    const gap = workingGaps[largestIndex];
    // A recursive redirect must be followed by a return sentinel. Once the
    // nested fragment returns, that byte unwinds the current interpreter level
    // while preserving the caller's DB and Y.
    const capacity = gap.length - 5;
    const chunkLength = largestSafeDialogPrefix(bytes, byteOffset, capacity);
    if (chunkLength === 0) return null;
    fragments.push({
      offset: gap.start,
      bytes: bytes.subarray(byteOffset, byteOffset + chunkLength),
    });
    gap.start += chunkLength + 5;
    gap.length -= chunkLength + 5;
    if (gap.length === 0) workingGaps.splice(largestIndex, 1);
    byteOffset += chunkLength;
  }

  gaps.splice(0, gaps.length, ...workingGaps);
  for (const fragment of fragments) {
    if ((fragment.offset >>> 16) !== bank) throw new Error("Fragment allocator crossed a ROM bank");
  }
  return fragments;
}

// Dialogue TBL stores only a 16-bit pointer-table address, so the interpreter
// reads the table, and the string it selects, through the current data bank.
// A translated string must therefore run in the bank holding its tables. That
// is usually its own bank, but inlined shared text can read another bank's
// table, as the Inventor's Friend reread line does with the bank-01 item names.
function dialogTableBank(entry) {
  const banks = new Set();
  for (const part of tokenize(entry.translation)) {
    if (part.type === "command" && part.name === "TBL") banks.add(parseValue(part.args[0]) >>> 16);
  }
  if (banks.size > 1) {
    throw new Error(`Translated dialog ${entry.offset} reads TBL tables from more than one bank`);
  }
  return banks.size ? [...banks][0] : null;
}

function dialogTerminator(bytes, offset) {
  const terminator = bytes[bytes.length - 1];
  if (![0xc0, 0xcc, 0xde, 0xe1].includes(terminator)) {
    throw new Error(`Translated dialog ${offset} does not end in a semantic terminator`);
  }
  return terminator;
}

function largestSafeDialogPrefix(bytes, start, maximum) {
  const parameterLengths = new Map(
    Object.values(DIALOG_COMMANDS).map(([opcode, types]) => [
      opcode,
      types.reduce((length, type) => length + ({ Byte: 1, Word: 2, Offset: 2, Address: 3, Binary: 0 }[type]), 0),
    ]),
  );
  let cursor = start;
  let best = 0;
  while (cursor < bytes.length) {
    const opcode = bytes[cursor];
    let unitLength = 1;
    if (opcode >= 0x80 && opcode < 0xc0) unitLength = 2;
    else if (opcode >= 0xc0) unitLength += parameterLengths.get(opcode) ?? 0;
    if (cursor + unitLength - start > maximum) break;
    cursor += unitLength;
    best = cursor - start;
  }
  return best;
}

function placeWithoutCrossingBank(cursor, size) {
  if (size > 0x8000) throw new Error(`A relocated string exceeds one mirrored HiROM half-bank (${size} bytes)`);
  const labelTableEnd = CONSOLE_EQUIPMENT_LABEL_TABLE.pcOffset
    + CONSOLE_EQUIPMENT_LABEL_TABLE.slotLength;
  while (true) {
    if ((cursor & 0xffff) < 0x8000) cursor = (cursor & ~0xffff) + 0x8000;
    const bankStart = cursor & ~0xffff;
    const start = cursor & 0xffff;
    if (start < CONSOLE_SELECTOR_END && start + size > CONSOLE_SELECTOR_START) {
      cursor = bankStart + CONSOLE_SELECTOR_END;
    }
    if (
      cursor < labelTableEnd
      && cursor + size > CONSOLE_EQUIPMENT_LABEL_TABLE.pcOffset
    ) {
      cursor = labelTableEnd;
    }
    const remaining = 0x10000 - (cursor & 0xffff);
    if (size <= remaining) return cursor;
    cursor = ((cursor + 0x10000) & ~0xffff) + 0x8000;
  }
}

function romPointer(offset) {
  const fileBank = offset >>> 16;
  const address = offset & 0xffff;
  if (address < 0x8000) {
    throw new Error(`Cannot address HiROM text offset ${offset.toString(16)} through a WRAM-mirrored bank`);
  }
  return { bank: 0x80 + fileBank, address };
}

function longCallTrampoline(offset) {
  const fileBank = offset >>> 16;
  const address = offset & 0xffff;
  return Buffer.from([
    0x22,
    address & 0xff,
    address >>> 8,
    0xc0 + fileBank,
    0x60,
  ]);
}

function scanDialogLength(rom, start) {
  const parameterLengths = [
    0, 2, 1, 1, 0, 4, 3, 3, 0, 1, 0, 0, 0, 0, 1, 3,
    0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 4,
    1, 0, 2, 1,
  ];
  const halt = new Set([0xc0, 0xcc, 0xd3, 0xde, 0xe1]);
  let cursor = start;
  while (cursor < rom.length) {
    const byte = rom[cursor++];
    if (byte < 0x80) continue;
    if (byte < 0xc0) {
      cursor += 1;
      continue;
    }
    const index = byte - 0xc0;
    if (index >= parameterLengths.length) throw new Error(`Unknown dialog opcode ${byte.toString(16)} at ${cursor - 1}`);
    cursor += parameterLengths[index];
    if (halt.has(byte)) return cursor - start;
  }
  throw new Error(`Unterminated dialog string at ${start.toString(16)}`);
}

function scanConsoleLength(rom, start) {
  const parameterLengths = [0, 2, 3, 1, 5, 3, 4, 4, 2, 3, null, 1, 0, 0];
  let cursor = start;
  while (cursor < rom.length) {
    const byte = rom[cursor++];
    if (byte >= 0x0e) continue;
    if (byte === 0) return cursor - start;
    if (byte === 0x0a) {
      while (rom[cursor++] !== 0xff) {
        if (cursor >= rom.length) throw new Error(`Unterminated console binary at ${start.toString(16)}`);
      }
      continue;
    }
    cursor += parameterLengths[byte];
  }
  throw new Error(`Unterminated console string at ${start.toString(16)}`);
}

function encodeDialog(source) {
  const output = [];
  let mode = null;
  let endedByHalt = false;

  const restoreBaseMode = () => {
    if (mode === "alternate") {
      output.push(0xd5);
      mode = "base";
    }
  };

  for (const part of tokenize(source)) {
    if (part.type === "text") {
      endedByHalt = false;
      for (const character of part.value) {
        const wideGlyph = DIALOG_WIDE_GLYPHS.get(character);
        if (wideGlyph !== undefined) {
          output.push(0x80, wideGlyph);
          continue;
        }

        const options = dialogCharacterOptions(character);
        if (!options.length) throw new Error(`Unsupported dialog character ${JSON.stringify(character)} in ${source}`);
        const option = options.find((candidate) => candidate.mode === mode) ?? options[0];
        if (mode !== option.mode) {
          output.push(option.mode === "base" ? 0xd5 : 0xd4);
          mode = option.mode;
        }
        output.push(option.byte);
      }
      continue;
    }

    if (part.name === "::") continue;
    const command = DIALOG_COMMANDS[part.name];
    if (!command) throw new Error(`Unknown dialog command [${part.value}]`);
    const [opcode, types, halt = false] = command;
    // $0EC6 combines the interpreter nesting depth with the alternate-font
    // flag.  The stock exit handler only recognizes a completed top-level
    // string when the whole word reaches zero, so an English string ending in
    // lowercase must explicitly restore the base font before it terminates.
    // D3 is a jump, not a semantic exit, and therefore preserves font state.
    if (halt && opcode !== 0xd3) restoreBaseMode();
    // Runtime text insertions render through stock routines which return in
    // base-font mode. Enter them in that same mode so both the inserted value
    // and the following text agree with the encoder's tracked state. This also
    // keeps E2's dynamic A/B/X/Y byte out of the lowercase alphabet.
    if (DIALOG_BASE_MODE_COMMANDS.has(part.name)) restoreBaseMode();
    output.push(opcode, ...encodeParameters(types, part.args));
    if (opcode === 0xd5) mode = "base";
    if (opcode === 0xd4) mode = "alternate";
    endedByHalt = halt;
  }

  if (!endedByHalt) {
    restoreBaseMode();
    output.push(0xcc);
  }
  return Buffer.from(output);
}

function dialogCharacterOptions(character) {
  const options = [];
  if (character === " ") return [{ mode: "base", byte: 0x20 }, { mode: "alternate", byte: 0x7f }];
  if (character >= "A" && character <= "Z") options.push({ mode: "base", byte: 0x21 + character.charCodeAt(0) - 65 });
  if (character >= "a" && character <= "z") options.push({ mode: "alternate", byte: 0x21 + character.charCodeAt(0) - 97 });
  if (character >= "0" && character <= "9") options.push({ mode: "base", byte: 0x73 + character.charCodeAt(0) - 48 });
  // Base 0x1F is the Japanese circular full stop. English periods use only
  // alternate 0x7E, even when that requires a temporary font-mode switch.
  const base = new Map([
    ["?", 0x0f], ["┌", 0x10], ["┘", 0x11], ["(", 0x12], [")", 0x13],
    [",", 0x1e], ["!", 0x7d], ["·", 0x7e], [":", 0x7f],
  ]);
  const alternate = new Map([
    ["…", 0x0f], ["→", 0x10], ["←", 0x11], ["↑", 0x12], ["↓", 0x13],
    ["\"", 0x1e], ["'", 0x1f], ["%", 0x75], ["*", 0x79],
    ["+", 0x7a], ["-", 0x7b], ["/", 0x7c], ["&", 0x7d], [".", 0x7e],
  ]);
  if (base.has(character)) options.push({ mode: "base", byte: base.get(character) });
  if (alternate.has(character)) options.push({ mode: "alternate", byte: alternate.get(character) });
  return options;
}

function encodeConsole(source) {
  const output = [];
  let endedByHalt = false;
  for (const part of tokenize(source)) {
    if (part.type === "text") {
      endedByHalt = false;
      for (const character of part.value) output.push(consoleCharacter(character, source));
      continue;
    }
    if (part.name === "ICON") {
      const icon = part.args.length === 1 ? consoleEquipmentIcon(part.args[0]) : undefined;
      if (!icon) throw new Error(`Unknown console equipment icon [${part.value}]`);
      output.push(icon.code);
      endedByHalt = false;
      continue;
    }
    if (part.name === "EICON") {
      if (part.args.length !== 1) {
        throw new Error(`Expected one equipment selector for [${part.value}]`);
      }
      output.push(CONSOLE_COMMANDS.TBL[0]);
      pushAddress(output, CONSOLE_EQUIPMENT_ICON_TABLE.snesAddress);
      pushWord(output, parseValue(part.args[0]));
      endedByHalt = false;
      continue;
    }
    if (part.name === "ELBL") {
      if (part.args.length !== 1) {
        throw new Error(`Expected one equipment selector for [${part.value}]`);
      }
      output.push(CONSOLE_COMMANDS.TBL[0]);
      pushAddress(output, CONSOLE_EQUIPMENT_LABEL_TABLE.snesAddress);
      pushWord(output, parseValue(part.args[0]));
      endedByHalt = false;
      continue;
    }
    const command = CONSOLE_COMMANDS[part.name];
    if (!command) throw new Error(`Unknown console command [${part.value}]`);
    const [opcode, types, halt = false] = command;
    output.push(opcode, ...encodeParameters(types, part.args));
    endedByHalt = halt;
  }
  if (!endedByHalt) output.push(0x00);
  return Buffer.from(output);
}

function consoleCharacter(character, source) {
  if (character === " ") return 0x20;
  if (character >= "A" && character <= "Z") return 0x21 + character.charCodeAt(0) - 65;
  if (character >= "a" && character <= "z") return 0xa1 + character.charCodeAt(0) - 97;
  if (character >= "0" && character <= "9") return 0x73 + character.charCodeAt(0) - 48;
  const symbols = new Map([
    ["!", 0x7d], ["·", 0x7e], [":", 0x7f], ["?", 0x84], ["►", 0x85],
    ["├", 0x86], ["┬", 0x87], ["┤", 0x88], ["┗", 0x8f], ["┓", 0x9f],
    ["▼", 0xa0], ["ー", 0xf3], ["(", 0xf4], [")", 0xf5], [",", 0xf6],
    ["┏", 0xf7], ["┛", 0xf8], ["*", 0xf9], ["+", 0xfa], ["-", 0xfb],
    ["/", 0xfc], ["&", 0xfd], [".", 0xfe],
    // The stock three-tile small-caps ENERGY label (EN, ER, GY).
    ["ℇ", 0x99], ["℞", 0x9a], ["⅁", 0x9b],
  ]);
  if (!symbols.has(character)) throw new Error(`Unsupported console character ${JSON.stringify(character)} in ${source}`);
  return symbols.get(character);
}

function assertEnglishPeriodEncoding() {
  const dialog = encodeDialog(".");
  const console = encodeConsole(".");
  if (!dialog.equals(Buffer.from([0xd4, 0x7e, 0xd5, DIALOG_RETURN]))) {
    throw new Error("English dialogue periods must use alternate-font glyph 0x7E");
  }
  if (!console.equals(Buffer.from([0xfe, 0x00]))) {
    throw new Error("English console periods must use glyph 0xFE");
  }
}

function assertDynamicTextEncoding() {
  const commands = [
    ["NAM:0", 0xc2, 1],
    ["TBL:018000,018002", 0xc5, 4],
    ["NUM:1,018000", 0xc6, 3],
    ["STR:018000", 0xcf, 3],
    ["DEC:1,1,018000", 0xdf, 4],
    ["TPL:1A", 0xe0, 1],
    ["E2:80", 0xe2, 2],
  ];

  for (const [command, opcode, parameterLength] of commands) {
    const encoded = encodeDialog(`a[${command}]a`);
    const commandIndex = encoded.indexOf(opcode);
    const nextTextIndex = commandIndex + parameterLength + 1;
    if (
      commandIndex < 1
      || encoded[commandIndex - 1] !== 0xd5
      || encoded[nextTextIndex] !== 0xd4
    ) {
      throw new Error(`Dynamic dialogue command ${command} must be bounded by base-font mode`);
    }
  }
}

function tokenize(source) {
  const parts = [];
  let cursor = 0;
  const pattern = /\[([^\]]+)\]/g;
  for (const match of source.matchAll(pattern)) {
    if (match.index > cursor) parts.push({ type: "text", value: source.slice(cursor, match.index) });
    const value = match[1];
    const colon = value.indexOf(":");
    parts.push({
      type: "command",
      value,
      name: value === "::" || colon === -1 ? value : value.slice(0, colon),
      args: value === "::" || colon === -1 ? [] : value.slice(colon + 1).split(","),
    });
    cursor = match.index + match[0].length;
  }
  if (cursor < source.length) parts.push({ type: "text", value: source.slice(cursor) });
  return parts;
}

function encodeParameters(types, args) {
  if (types.length !== args.length) {
    throw new Error(`Expected ${types.length} parameters, got ${args.length}: ${args.join(",")}`);
  }
  const output = [];
  for (let index = 0; index < types.length; index += 1) {
    const type = types[index];
    const argument = args[index];
    if (type === "Byte") output.push(parseValue(argument) & 0xff);
    else if (type === "Word" || type === "Offset") pushWord(output, parseValue(argument));
    else if (type === "Address") pushAddress(output, parseAddress(argument));
    else if (type === "Binary") {
      const compact = argument.replace(/[^0-9a-f]/gi, "");
      if (compact.length % 2) throw new Error(`Odd-length binary parameter ${argument}`);
      output.push(...Buffer.from(compact, "hex"), 0xff);
    } else throw new Error(`Unsupported parameter type ${type}`);
  }
  return output;
}

function parseValue(expression) {
  if (/^[0-9a-f]+$/i.test(expression)) return Number.parseInt(expression, 16);
  const match = expression.match(/^[&@][A-Za-z0-9_]*_([0-9A-F]{6})(?:\+([0-9A-F]+))?$/i);
  if (!match) throw new Error(`Cannot resolve expression ${expression}`);
  return Number.parseInt(match[1], 16) + (match[2] ? Number.parseInt(match[2], 16) : 0);
}

function parseAddress(expression) {
  if (/^[0-9a-f]{6}$/i.test(expression)) return Number.parseInt(expression, 16);
  const offset = parseValue(expression);
  const pointer = romPointer(offset);
  return (pointer.bank << 16) | pointer.address;
}

function pushWord(output, value) {
  output.push(value & 0xff, (value >>> 8) & 0xff);
}

function pushAddress(output, value) {
  output.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff);
}

function installDialogFont(rom, font) {
  // Each stock glyph occupies a 16x16 four-tile cell, but the English renderer
  // advances by eight pixels. Install a native 8x16 bitmap in the cell's left
  // tile column instead of distorting the original art with horizontal
  // downsampling. Spleen's two-pixel stems remain distinct at SNES resolution.
  const baseGlyphs = [
    ...[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((character, index) => [0x21 + index, character]),
    ...[..."0123456789"].map((character, index) => [0x73 + index, character]),
    [0x0f, "?"], [0x10, "┌"], [0x11, "┘"], [0x12, "("], [0x13, ")"],
    [0x1e, ","], [0x20, " "], [0x7d, "!"], [0x7e, "·"], [0x7f, ":"],
  ];
  const alternateGlyphs = [
    ...[..."abcdefghijklmnopqrstuvwxyz"].map((character, index) => [0x21 + index, character]),
    [0x0f, "…"], [0x10, "→"], [0x11, "←"], [0x12, "↑"], [0x13, "↓"],
    [0x1e, "\""], [0x1f, "'"], [0x75, "%"],
    // Menus address this cell directly for their A-button selection marker.
    // Keep the compact English A here; the dialogue encoder reserves the cell.
    [0x76, "A"], [0x79, "*"],
    [0x7a, "+"], [0x7b, "-"], [0x7c, "/"], [0x7d, "&"], [0x7e, "."],
    [0x7f, " "],
  ];

  for (const [code, character] of baseGlyphs) {
    installBitmapGlyph(rom, 0x040000 + code * 64, font, character);
  }
  for (const [code, character] of alternateGlyphs) {
    installBitmapGlyph(rom, 0x042000 + code * 64, font, character);
  }

  const bytePatches = [
    [0x04a65a, 0x03, 0x02], // line-wrap width for a one-byte glyph
    [0x04a768, 0x03, 0x02], // rendered-width accumulator
    [0x04a772, 0x03, 0x02], // horizontal cursor
  ];
  for (const [offset, expected, replacement] of bytePatches) {
    if (sourceRom[offset] !== expected) {
      throw new Error(`Unexpected dialogue renderer byte at 0x${offset.toString(16).toUpperCase()}`);
    }
    rom[offset] = replacement;
  }
}

function range(start, end) {
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

function validateDialogFont(font) {
  const expected = {
    schemaVersion: 1,
    name: "Spleen",
    variant: "8x16",
    version: "2.2.0",
    license: "BSD-2-Clause",
    sourceSha256: DIALOG_FONT_SOURCE_SHA256,
    subsetSha256: DIALOG_FONT_SUBSET_SHA256,
    cellWidth: 8,
    cellHeight: 16,
  };
  for (const [field, value] of Object.entries(expected)) {
    if (font[field] !== value) {
      throw new Error(`Dialogue font ${field} is ${JSON.stringify(font[field])}; expected ${JSON.stringify(value)}`);
    }
  }
  if (!font.glyphs || typeof font.glyphs !== "object" || Array.isArray(font.glyphs)) {
    throw new Error("Dialogue font glyphs must be an object");
  }
  for (const [codepoint, bitmap] of Object.entries(font.glyphs)) {
    if (!/^(?:0|[1-9]\d*)$/.test(codepoint) || !/^[0-9a-f]{32}$/.test(bitmap)) {
      throw new Error(`Invalid dialogue font glyph ${JSON.stringify(codepoint)}`);
    }
  }
  const canonical = Object.entries(font.glyphs)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([codepoint, bitmap]) => `${codepoint}:${bitmap}`)
    .join("\n") + "\n";
  const actualHash = createHash("sha256").update(canonical).digest("hex");
  if (actualHash !== DIALOG_FONT_SUBSET_SHA256) {
    throw new Error(`Dialogue font subset SHA-256 is ${actualHash}; expected ${DIALOG_FONT_SUBSET_SHA256}`);
  }
}

function validateMenuFont(font) {
  const expected = {
    schemaVersion: 1,
    subsetSha256: MENU_FONT_SUBSET_SHA256,
    cellWidth: 8,
    cellHeight: 8,
  };
  const expectedSource = {
    name: "Press Start 2P",
    version: "3.000",
    license: "OFL-1.1",
    sha256: MENU_FONT_SOURCE_SHA256,
  };
  for (const [field, value] of Object.entries(expected)) {
    if (font[field] !== value) {
      throw new Error(`Menu font ${field} is ${JSON.stringify(font[field])}; expected ${JSON.stringify(value)}`);
    }
  }
  for (const [field, value] of Object.entries(expectedSource)) {
    if (font.source?.[field] !== value) {
      throw new Error(`Menu font source ${field} is ${JSON.stringify(font.source?.[field])}; expected ${JSON.stringify(value)}`);
    }
  }
  if (!font.glyphs || typeof font.glyphs !== "object" || Array.isArray(font.glyphs)) {
    throw new Error("Menu font glyphs must be an object");
  }
  for (const [codepoint, bitmap] of Object.entries(font.glyphs)) {
    if (!/^(?:0|[1-9]\d*)$/.test(codepoint) || !/^[0-9a-f]{16}$/.test(bitmap)) {
      throw new Error(`Invalid menu font glyph ${JSON.stringify(codepoint)}`);
    }
    // Console text advances exactly eight pixels, so the rightmost column
    // must stay blank to separate adjacent characters.
    if (hexGlyphRows(bitmap).some((row) => row[7] === "#")) {
      throw new Error(`Menu font glyph ${codepoint} touches the spacing column`);
    }
  }
  const canonical = Object.entries(font.glyphs)
    .sort(([left], [right]) => Number(left) - Number(right))
    .map(([codepoint, bitmap]) => `${codepoint}:${bitmap}`)
    .join("\n") + "\n";
  const actualHash = createHash("sha256").update(canonical).digest("hex");
  if (actualHash !== MENU_FONT_SUBSET_SHA256) {
    throw new Error(`Menu font subset SHA-256 is ${actualHash}; expected ${MENU_FONT_SUBSET_SHA256}`);
  }
}

function consoleGlyphRows(bitmap, code) {
  // Console text tiles use color index 1 for ink and 3 for the background.
  return Array.from({ length: 8 }, (_, row) => {
    const plane0 = bitmap[code * 16 + row * 2];
    const plane1 = bitmap[code * 16 + row * 2 + 1];
    return Array.from({ length: 8 }, (_, x) => {
      const value = ((plane0 >>> (7 - x)) & 1) | (((plane1 >>> (7 - x)) & 1) << 1);
      if (value !== 1 && value !== 3) {
        throw new Error(`Console glyph 0x${code.toString(16)} uses color index ${value}`);
      }
      return value === 1 ? "#" : ".";
    }).join("");
  });
}

function hexGlyphRows(bitmap) {
  return Array.from({ length: 8 }, (_, row) => {
    const value = Number.parseInt(bitmap.slice(row * 2, row * 2 + 2), 16);
    return Array.from({ length: 8 }, (_, x) => (value & (0x80 >>> x) ? "#" : ".")).join("");
  });
}

function installBitmapGlyph(rom, offset, font, character) {
  const codepoint = character.codePointAt(0);
  const bitmap = font.glyphs[codepoint];
  if (!bitmap) throw new Error(`Spleen has no bundled glyph for ${JSON.stringify(character)}`);
  const targetPixels = Array.from({ length: 16 }, () => Array(16).fill(3));
  for (let y = 0; y < 16; y += 1) {
    const row = Number.parseInt(bitmap.slice(y * 2, y * 2 + 2), 16);
    for (let x = 0; x < 8; x += 1) {
      // The stock dialogue palettes use index 1 for the visible stroke and
      // index 3 for the transparent/background portion of each glyph.
      if (row & (1 << (7 - x))) targetPixels[y][x] = 1;
    }
  }
  writeGlyph(rom, offset, targetPixels);
}

function writeGlyph(rom, offset, pixels) {
  for (let tile = 0; tile < 4; tile += 1) {
    const tileX = tile & 1;
    const tileY = tile >>> 1;
    for (let y = 0; y < 8; y += 1) {
      let plane0 = 0;
      let plane1 = 0;
      for (let x = 0; x < 8; x += 1) {
        const value = pixels[tileY * 8 + y][tileX * 8 + x];
        const shift = 7 - x;
        plane0 |= (value & 1) << shift;
        plane1 |= ((value >>> 1) & 1) << shift;
      }
      rom[offset + tile * 16 + y * 2] = plane0;
      rom[offset + tile * 16 + y * 2 + 1] = plane1;
    }
  }
}

function installBattleMissGlyphs(rom) {
  const slotLength = BATTLE_UI_BITMAP_END - BATTLE_UI_BITMAP_START;
  const bitmap = expandQuintetLz(sourceRom, BATTLE_UI_BITMAP_START, slotLength);
  if (bitmap.length !== 0x2000 || sha256(bitmap) !== BATTLE_UI_BITMAP_SHA256) {
    throw new Error("Unexpected battle UI bitmap at 0x132D06");
  }

  // Zero damage is displayed with tiles 2A and 2B. In the Japanese asset
  // those tiles spell スカ; put two narrow Latin letters in each tile so the
  // stock two-sprite actor displays MISS without requiring any battle-code or
  // object-layout changes.
  createBattleLabelTile("M", "I").copy(bitmap, BATTLE_MISS_TILE_OFFSET);
  createBattleLabelTile("S", "S").copy(bitmap, BATTLE_MISS_TILE_OFFSET + 0x20);

  const compressed = compactQuintetLz(bitmap);
  if (compressed.length > slotLength) {
    throw new Error(
      `English battle UI bitmap needs ${compressed.length} bytes but has ${slotLength}`,
    );
  }
  const expanded = expandQuintetLz(compressed, 0, compressed.length);
  if (!expanded.equals(bitmap)) throw new Error("Battle UI bitmap compression did not round-trip");
  compressed.copy(rom, BATTLE_UI_BITMAP_START);
}

function installConsoleFont(rom) {
  const slotLength = CONSOLE_FONT_BITMAP_END - CONSOLE_FONT_BITMAP_START;
  const bitmap = expandQuintetLz(sourceRom, CONSOLE_FONT_BITMAP_START, slotLength);
  if (bitmap.length !== 0x1000 || sha256(bitmap) !== CONSOLE_FONT_BITMAP_SHA256) {
    throw new Error("Unexpected console font bitmap at 0x12873D");
  }

  // Menus and robot naming share this font. Replace the stock half-width
  // Latin letters, digits, and punctuation with the pinned 8x8 menu font.
  // Its capitals fill rows 0-6 and descenders use row 7, one row higher than
  // the stock glyphs, which squeezed descenders into a 7-row cell.
  const occupiedCodes = new Set();
  for (const [codepoint, hexRows] of Object.entries(menuFont.glyphs)) {
    const character = String.fromCodePoint(Number(codepoint));
    const code = consoleCharacter(character, "menu font");
    if (code === 0x20 || occupiedCodes.has(code)) {
      throw new Error(`Menu font glyph ${JSON.stringify(character)} has no unique console cell`);
    }
    occupiedCodes.add(code);
    createConsoleGlyphTile(character, hexGlyphRows(hexRows)).copy(bitmap, code * 16);
  }

  // Give the L1-L9 level ligatures the same metrics. Raise each one row so it
  // shares the capital line and baseline. Then shorten the L's three-pixel
  // foot to two pixels and move the unchanged four-pixel digit one column
  // left. That frees the eighth column, so "L5METAL" keeps the same one-pixel
  // gap as every other pair of menu glyphs.
  for (const code of CONSOLE_LEVEL_LIGATURE_CODES) {
    const rows = consoleGlyphRows(bitmap, code);
    const stemOnly = rows.slice(1, 7).every((row) => row[0] === "#" && row.slice(1, 4) === "...");
    if (rows[0] !== "........" || !stemOnly || rows[7].slice(0, 4) !== "###.") {
      throw new Error(`Console level ligature 0x${code.toString(16)} does not match the stock layout`);
    }
    const compacted = [...rows.slice(1), "........"]
      .map((row) => `${row.slice(0, 2)}.${row.slice(4, 8)}.`);
    createConsoleGlyphTile(`ligature 0x${code.toString(16)}`, compacted).copy(bitmap, code * 16);
  }

  for (const [name, icon] of Object.entries(CONSOLE_EQUIPMENT_ICONS)) {
    if (!Number.isInteger(icon.code) || icon.code < 0x0f || icon.code > 0xff) {
      throw new Error(`Console equipment icon ${name} has an invalid character code`);
    }
    if (occupiedCodes.has(icon.code)) {
      throw new Error(`Console equipment icon code 0x${icon.code.toString(16)} is duplicated`);
    }
    occupiedCodes.add(icon.code);
    createConsoleGlyphTile(name, icon.pixels).copy(bitmap, icon.code * 16);
  }

  const compressed = compactQuintetLz(bitmap);
  if (compressed.length > slotLength) {
    throw new Error(
      `English console font needs ${compressed.length} bytes but has ${slotLength}`,
    );
  }
  const expanded = expandQuintetLz(compressed, 0, compressed.length);
  if (!expanded.equals(bitmap)) throw new Error("Console font bitmap compression did not round-trip");
  compressed.copy(rom, CONSOLE_FONT_BITMAP_START);
}

function installMenuExitIcon(rom, icon) {
  const original = Buffer.concat(MENU_EXIT_TILE_OFFSETS.map(
    (offset) => sourceRom.subarray(offset, offset + 0x20),
  ));
  if (sha256(original) !== MENU_EXIT_SOURCE_SHA256) {
    throw new Error("Unexpected Japanese menu exit tiles");
  }
  validateIndexedIcon(icon, "Robotrek menu exit icon");

  // Both menus use the same uncompressed 4bpp icon. Its bottom tile row is
  // 0x200 bytes after the top row in the stock sheet. Preserve the palette,
  // tilemap, and shared border while replacing おわり with Robotrek's END art.
  const tiles = MENU_EXIT_TILE_OFFSETS.map((_, index) => indexedIconTile(icon, index));
  if (sha256(Buffer.concat(tiles)) !== MENU_EXIT_TARGET_SHA256) {
    throw new Error("Robotrek menu exit tiles do not match the pinned reference");
  }
  for (const [index, offset] of MENU_EXIT_TILE_OFFSETS.entries()) {
    tiles[index].copy(rom, offset);
  }
}

function installRustOffIcon(rom, icon) {
  // The Rust-Off bottle's label carries the Japanese サビ ("rust"). The game
  // stores two uncompressed 4bpp copies of the art: the menus' item sheet and
  // the sprite shown beside "Use on which robot?". Reletter the label in both;
  // it lies entirely in the bottom two tiles, so the bottle, cap, and mirrored
  // top half are unchanged.
  const spriteSource = Buffer.concat(RUST_OFF_SPRITE_TILE_OFFSETS.map(
    (offset) => sourceRom.subarray(offset, offset + 0x20),
  ));
  const menuSource = Buffer.concat(RUST_OFF_MENU_TILE_OFFSETS.map(
    (offset) => sourceRom.subarray(offset, offset + 0x20),
  ));
  if (sha256(spriteSource) !== RUST_OFF_SPRITE_SOURCE_SHA256) {
    throw new Error("Unexpected Rust-Off sprite tiles");
  }
  if (sha256(menuSource) !== RUST_OFF_MENU_SOURCE_SHA256) {
    throw new Error("Unexpected Rust-Off item-screen tiles");
  }
  validateIndexedIcon(icon, "Rust-Off icon");

  const [topLeft, topRight, bottomLeft, bottomRight] = [0, 1, 2, 3].map(
    (index) => indexedIconTile(icon, index),
  );
  if (!Buffer.concat([topLeft, topRight]).equals(spriteSource.subarray(0, 0x40))) {
    throw new Error("The Rust-Off icon must keep the stock top half that the bag sheet mirrors");
  }
  const label = Buffer.concat([bottomLeft, bottomRight]);
  if (sha256(label) !== RUST_OFF_LABEL_TARGET_SHA256) {
    throw new Error("Rust-Off label tiles do not match the pinned art");
  }
  bottomLeft.copy(rom, RUST_OFF_SPRITE_TILE_OFFSETS[2]);
  bottomRight.copy(rom, RUST_OFF_SPRITE_TILE_OFFSETS[3]);
  bottomLeft.copy(rom, RUST_OFF_MENU_TILE_OFFSETS[1]);
  bottomRight.copy(rom, RUST_OFF_MENU_TILE_OFFSETS[2]);
}

function installScrapNumberIcons(rom, asset) {
  // The twelve scraps share one icon, so the item screens tell Scrap 3 from
  // Scrap 7 only by the name under the cursor. Give each its letter or number
  // in the bottom-right corner. That corner is one tile, so every scrap keeps
  // the three stock tiles and gets a fourth of its own.
  const sheetTile = (buffer, tile) => {
    const start = ITEM_SHEET_START + tile * 0x20;
    return buffer.subarray(start, start + 0x20);
  };
  const stockTiles = SCRAP_ICON_SHEET_TILES.map((tile) => sheetTile(sourceRom, tile));
  if (sha256(Buffer.concat(stockTiles)) !== SCRAP_ICON_SOURCE_SHA256) {
    throw new Error("Unexpected scrap item-screen tiles");
  }
  for (const tile of SCRAP_NUMBER_SHEET_TILES) {
    if (!sheetTile(sourceRom, tile).every((byte) => byte === 0)) {
      throw new Error(`Item sheet tile ${tile.toString(16)} is not blank`);
    }
  }

  if (!Array.isArray(asset.icons) || asset.icons.length !== SCRAP_NUMBER_SHEET_TILES.length) {
    throw new Error(`Expected ${SCRAP_NUMBER_SHEET_TILES.length} numbered scrap icons`);
  }
  const numberTiles = asset.icons.map((entry, index) => {
    const description = `Scrap icon ${index + 1} (${entry.item})`;
    if (entry.itemId !== SCRAP_FIRST_ITEM_ID + index) {
      throw new Error(`${description} must belong to item ${SCRAP_FIRST_ITEM_ID + index}`);
    }
    const icon = { width: asset.width, height: asset.height, pixels: entry.pixels };
    validateIndexedIcon(icon, description);
    for (const [quadrant, stockTile] of stockTiles.slice(0, 3).entries()) {
      if (!indexedIconTile(icon, quadrant).equals(stockTile)) {
        throw new Error(`${description} must keep the stock art outside its bottom-right tile`);
      }
    }
    return indexedIconTile(icon, 3);
  });
  if (new Set(numberTiles.map((tile) => tile.toString("hex"))).size !== numberTiles.length) {
    throw new Error("Two scraps have the same numbered tile");
  }
  if (sha256(Buffer.concat(numberTiles)) !== SCRAP_NUMBER_TILES_TARGET_SHA256) {
    throw new Error("Numbered scrap tiles do not match the pinned art");
  }

  const tilemaps = expandQuintetLz(
    sourceRom,
    ITEM_ICON_TILEMAPS_START,
    ITEM_ICON_TILEMAPS_END - ITEM_ICON_TILEMAPS_START,
  );
  if (tilemaps.length !== 0x800 || sha256(tilemaps) !== ITEM_ICON_TILEMAPS_SHA256) {
    throw new Error("Unexpected item icon tilemaps at 0x0103BA");
  }
  const stockPointer = sourceRom.subarray(ITEM_ICON_TILEMAPS_POINTER, ITEM_ICON_TILEMAPS_POINTER + 3);
  if (!stockPointer.equals(packMapResourcePointer(ITEM_ICON_TILEMAPS_START))) {
    throw new Error("Unexpected item icon tilemap pointer at 0x0C80B2");
  }
  for (let offset = 0; offset < tilemaps.length; offset += 2) {
    const sheetIndex = (tilemaps.readUInt16LE(offset) & 0x3ff) - ITEM_SHEET_FIRST_TILE;
    if (SCRAP_NUMBER_SHEET_TILES.includes(sheetIndex)) {
      throw new Error(`Item ${offset >>> 3} already draws sheet tile ${sheetIndex.toString(16)}`);
    }
  }

  const tilemapWord = (tile) => SCRAP_ICON_ATTRIBUTES | (ITEM_SHEET_FIRST_TILE + tile);
  for (const [index, numberTile] of numberTiles.entries()) {
    const itemId = SCRAP_FIRST_ITEM_ID + index;
    for (const [quadrant, tile] of SCRAP_ICON_SHEET_TILES.entries()) {
      if (tilemaps.readUInt16LE(itemId * 8 + quadrant * 2) !== tilemapWord(tile)) {
        throw new Error(`Item ${itemId} does not draw the stock scrap icon`);
      }
    }
    const sheetIndex = SCRAP_NUMBER_SHEET_TILES[index];
    tilemaps.writeUInt16LE(tilemapWord(sheetIndex), itemId * 8 + 6);
    numberTile.copy(rom, ITEM_SHEET_START + sheetIndex * 0x20);
  }

  const compressed = compactQuintetLz(tilemaps);
  if (compressed.length > ITEM_ICON_TILEMAPS_SLOT_LENGTH) {
    throw new Error(
      `Item icon tilemaps need ${compressed.length} bytes but have ${ITEM_ICON_TILEMAPS_SLOT_LENGTH}`,
    );
  }
  const expanded = expandQuintetLz(compressed, 0, compressed.length);
  if (!expanded.equals(tilemaps)) throw new Error("Item icon tilemap compression did not round-trip");
  const slotEnd = ITEM_ICON_TILEMAPS_TARGET + ITEM_ICON_TILEMAPS_SLOT_LENGTH;
  if (!rom.subarray(ITEM_ICON_TILEMAPS_TARGET, slotEnd).every((byte) => byte === 0xff)) {
    throw new Error("Item icon tilemaps do not occupy free expanded ROM");
  }
  compressed.copy(rom, ITEM_ICON_TILEMAPS_TARGET);
  packMapResourcePointer(ITEM_ICON_TILEMAPS_TARGET).copy(rom, ITEM_ICON_TILEMAPS_POINTER);
}

function installEndingLettering(rom) {
  // After the credits the heroes fly off and a cyan おしまい ("the end") stays
  // in the lower right. Robotrek shows END there: the E, N, and D of the
  // rainbow THE END card that precedes the credits, in the kana's cyan. The
  // Japanese sheet holds that card too, so the same letters come from its own
  // cells. The card's eight gradient steps become the kana's cyan, and its
  // two edge tones become the two darkest blues of the kana's palette.
  const sheetLength = ENDING_SHEET_END - ENDING_SHEET_START;
  const sheet = expandQuintetLz(sourceRom, ENDING_SHEET_START, sheetLength);
  if (sheet.length !== 0x2000 || sha256(sheet) !== ENDING_SHEET_SHA256) {
    throw new Error("Unexpected ending sprite sheet at 0x1246B5");
  }
  const letterTiles = ENDING_CARD_LETTER_CELLS.map((cell) => {
    const pixels = sheetCellPixels(sheet, cell).map((row) => [...row].map((pixel) => {
      const color = ENDING_CARD_TO_KANA_COLORS[Number.parseInt(pixel, 16)];
      if (color === undefined) {
        throw new Error(`Ending card cell ${cell.toString(16)} uses color index ${pixel}`);
      }
      return color;
    }).join(""));
    const icon = { width: 16, height: 16, pixels };
    return [0, 1, 2, 3].map((quadrant) => indexedIconTile(icon, quadrant));
  });
  if (sha256(Buffer.concat(letterTiles.flat())) !== ENDING_END_CELLS_TARGET_SHA256) {
    throw new Error("Ending END cells do not match the pinned art");
  }
  // E, N, and D take the first three kana cells. The fourth is cleared.
  for (const [index, cell] of ENDING_KANA_CELLS.entries()) {
    for (const [quadrant, offset] of sheetCellTileOffsets(cell).entries()) {
      if (index < letterTiles.length) letterTiles[index][quadrant].copy(sheet, offset);
      else sheet.fill(0x00, offset, offset + 0x20);
    }
  }
  const compressedSheet = compactQuintetLz(sheet);
  if (compressedSheet.length > sheetLength) {
    throw new Error(
      `English ending sprite sheet needs ${compressedSheet.length} bytes but has ${sheetLength}`,
    );
  }
  if (!expandQuintetLz(compressedSheet, 0, compressedSheet.length).equals(sheet)) {
    throw new Error("Ending sprite sheet compression did not round-trip");
  }

  const animationsLength = ENDING_ANIMATIONS_END - ENDING_ANIMATIONS_START;
  const animations = expandQuintetLz(sourceRom, ENDING_ANIMATIONS_START, animationsLength);
  if (sha256(animations) !== ENDING_ANIMATIONS_SHA256) {
    throw new Error("Unexpected ending animations at 0x16648D");
  }
  // The data opens with one 16-bit offset per animation. An animation is a
  // list of duration and frame-offset words that ends in FFFF. A frame is
  // four extents around the actor's position (left, right, up, down), two
  // four-byte boxes that every frame of this data shares, a piece count, and
  // seven bytes per piece: size (1 is 16x16), x, x when mirrored, y, y when
  // flipped, sheet tile, and attributes. Attributes 08 select the kana's
  // palette. The actor stands at the frame's bottom center.
  const frame = (halfWidth, pieces) => Buffer.from([
    halfWidth, halfWidth, 0x10, 0x00,
    0xf8, 0xf0, 0x01, 0x01, 0xf8, 0xf0, 0x10, 0x10,
    pieces.length,
    ...pieces.flatMap(([x, cell]) => [0x01, x, halfWidth * 2 - 0x10 - x, 0x00, 0x00, cell, 0x08]),
    0xff, 0xff,
  ]);
  const frameOffset = animations.readUInt16LE(
    animations.readUInt16LE(ENDING_KANA_ANIMATION * 2) + 2,
  );
  // The kana are four cells 32 pixels apart. The engine walks the frames in
  // order up to the FFFF that ends them, and this frame is the last, so a
  // shorter frame only moves that end marker.
  const kanaFrame = frame(0x38, ENDING_KANA_CELLS.map((cell, index) => [index * 0x20, cell]));
  if (!animations.subarray(frameOffset).equals(kanaFrame)) {
    throw new Error("Unexpected ending kana frame");
  }
  // END is three adjoining cells, centered where the kana were.
  const endFrame = frame(
    0x18,
    ENDING_KANA_CELLS.slice(0, letterTiles.length).map((cell, index) => [index * 0x10, cell]),
  );
  const englishAnimations = Buffer.concat([animations.subarray(0, frameOffset), endFrame]);
  const compressedAnimations = compactQuintetLz(englishAnimations);
  if (compressedAnimations.length > animationsLength) {
    throw new Error(
      `English ending animations need ${compressedAnimations.length} bytes but have ${animationsLength}`,
    );
  }
  if (!expandQuintetLz(compressedAnimations, 0, compressedAnimations.length).equals(englishAnimations)) {
    throw new Error("Ending animation compression did not round-trip");
  }

  compressedSheet.copy(rom, ENDING_SHEET_START);
  compressedAnimations.copy(rom, ENDING_ANIMATIONS_START);
}

function sheetCellTileOffsets(cell) {
  // A 16x16 cell of a 16-tile-wide 4bpp sheet, named by its top-left tile:
  // top-left, top-right, bottom-left, bottom-right.
  return [cell, cell + 0x01, cell + 0x10, cell + 0x11].map((tile) => tile * 0x20);
}

function sheetCellPixels(sheet, cell) {
  // The inverse of indexedIconTile: sixteen rows of sixteen hex color indices.
  const pixels = Array.from({ length: 16 }, () => Array(16).fill(0));
  for (const [quadrant, offset] of sheetCellTileOffsets(cell).entries()) {
    const tileX = (quadrant & 1) * 8;
    const tileY = (quadrant >>> 1) * 8;
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        for (let plane = 0; plane < 4; plane += 1) {
          const byte = sheet[offset + y * 2 + (plane >>> 1) * 0x10 + (plane & 1)];
          pixels[tileY + y][tileX + x] |= ((byte >>> (7 - x)) & 1) << plane;
        }
      }
    }
  }
  return pixels.map((row) => row.map((pixel) => pixel.toString(16)).join(""));
}

function packMapResourcePointer(pcOffset) {
  // Map resource headers pack each pointer as low byte, high byte, bank. The
  // loader at $84:8EBE forms a selector from bank * 2 plus the high byte's top
  // bit, and keeps the other 15 bits as the address. Selectors 0-11 name the
  // upper halves of banks 8C-97; selector 12 and up name the lower halves of
  // banks C0 onward. Only the latter form is needed here.
  const address = pcOffset & 0xffff;
  const selector = (pcOffset >>> 16) + 12;
  if (address >= 0x8000 || selector > 0x73) {
    throw new Error(`Cannot pack ${pcOffset.toString(16)} as a map resource pointer`);
  }
  return Buffer.from([address & 0xff, (address >>> 8) | ((selector & 1) << 7), selector >>> 1]);
}

function validateIndexedIcon(icon, description) {
  if (
    icon.width !== 16 || icon.height !== 16
    || !Array.isArray(icon.pixels) || icon.pixels.length !== 16
    || icon.pixels.some((row) => typeof row !== "string" || !/^[0-9a-f]{16}$/.test(row))
  ) {
    throw new Error(`${description} must be a 16x16 indexed bitmap`);
  }
}

function indexedIconTile(icon, index) {
  // Tiles are numbered top-left, top-right, bottom-left, bottom-right.
  const tile = Buffer.alloc(0x20);
  const tileX = (index & 1) * 8;
  const tileY = (index >>> 1) * 8;
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const pixel = Number.parseInt(icon.pixels[tileY + y][tileX + x], 16);
      for (let plane = 0; plane < 4; plane += 1) {
        const byte = y * 2 + (plane >>> 1) * 0x10 + (plane & 1);
        tile[byte] |= ((pixel >>> plane) & 1) << (7 - x);
      }
    }
  }
  return tile;
}

function installConsoleEquipmentIconTable(rom) {
  const { pcOffset } = CONSOLE_EQUIPMENT_ICON_TABLE;
  const table = createConsoleEquipmentIconTable();
  const end = pcOffset + table.length;
  if (end > EXPANSION_START) {
    throw new Error("Console equipment icon table overlaps relocated text");
  }
  if (!rom.subarray(pcOffset, end).every((byte) => byte === 0xff)) {
    throw new Error("Console equipment icon table does not occupy free expanded ROM");
  }

  const nameOffsets = [...EQUIPMENT_ICON_BY_OFFSET.keys()];
  for (const [itemId, family] of EQUIPMENT_ICON_BY_ITEM_ID) {
    const sourceNamePointer = sourceRom.readUInt16LE(0x01f774 + itemId * 2);
    const expectedNamePointer = Number.parseInt(nameOffsets[itemId - 1], 16) & 0xffff;
    if (sourceNamePointer !== expectedNamePointer) {
      throw new Error(
        `Equipment icon table item ${itemId} (${family}) does not match the stock name table`,
      );
    }
  }

  table.copy(rom, pcOffset);
}

function installConsoleEquipmentLabelTable(rom) {
  const {
    pcOffset,
    snesAddress,
    entryCount,
    slotLength,
    nameColumns,
  } = CONSOLE_EQUIPMENT_LABEL_TABLE;
  const table = Buffer.alloc(slotLength);
  const pointerBytes = entryCount * 2;
  const tableAddress = snesAddress & 0xffff;
  const emptyStringAddress = tableAddress + pointerBytes;

  for (let itemId = 0; itemId < entryCount; itemId += 1) {
    table.writeUInt16LE(emptyStringAddress, itemId * 2);
  }

  const entriesByOffset = new Map(entries.map((entry) => [entry.offset, entry]));
  const labels = [["01F8A9", null], ...EQUIPMENT_ICON_BY_OFFSET.entries()];
  let cursor = pointerBytes + 1;

  for (const [itemId, [offset, family]] of labels.entries()) {
    const entry = entriesByOffset.get(offset);
    if (!entry) throw new Error(`Missing equipment label ${offset}`);
    const name = entry.translation.trim();
    if (!name || name.includes("[") || name.length > nameColumns) {
      throw new Error(
        `Equipment label ${offset} must be one to ${nameColumns} literal console characters`,
      );
    }
    const label = family === null
      ? ` ${name.padEnd(nameColumns)}`
      : `[ICON:${family}]${name.padEnd(nameColumns)}`;
    const bytes = encodeConsole(label);
    if (bytes.length !== nameColumns + 2) {
      throw new Error(`Equipment label ${offset} does not occupy its fixed-width row`);
    }
    if (cursor + bytes.length > slotLength) {
      throw new Error("Console equipment label table exceeds its reserved slot");
    }
    table.writeUInt16LE(tableAddress + cursor, itemId * 2);
    bytes.copy(table, cursor);
    cursor += bytes.length;
  }

  const end = pcOffset + slotLength;
  if (!rom.subarray(pcOffset, end).every((byte) => byte === 0xff)) {
    throw new Error("Console equipment label table does not occupy free expanded ROM");
  }
  table.copy(rom, pcOffset);
}

function createConsoleGlyphTile(name, pixels) {
  if (
    !Array.isArray(pixels)
    || pixels.length !== 8
    || pixels.some((row) => typeof row !== "string" || !/^[.#]{8}$/.test(row))
  ) {
    throw new Error(`Console glyph ${name} must be an 8x8 . and # bitmap`);
  }

  const tile = Buffer.alloc(16, 0xff);
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      if (pixels[y][x] === "#") tile[y * 2 + 1] &= ~(1 << (7 - x));
    }
  }
  return tile;
}

function createBattleLabelTile(left, right) {
  const patterns = new Map([
    ["M", [0b101, 0b111, 0b101, 0b101, 0b101]],
    ["I", [0b111, 0b010, 0b010, 0b010, 0b111]],
    ["S", [0b111, 0b100, 0b111, 0b001, 0b111]],
  ]);
  const pixels = Array.from({ length: 8 }, () => Array(8).fill(0));
  for (const [character, startX] of [[left, 0], [right, 4]]) {
    const pattern = patterns.get(character);
    if (!pattern) throw new Error(`Unsupported battle-label character ${character}`);
    for (let y = 0; y < pattern.length; y += 1) {
      for (let x = 0; x < 3; x += 1) {
        if (pattern[y] & (1 << (2 - x))) pixels[y + 1][startX + x] = 0x0b;
      }
    }
  }

  // The damage-number palette uses index B for the light face and index 1 for
  // its dark edge. Add the same one-pixel lower-right edge used by the digits.
  const face = pixels.map((row) => row.map((pixel) => pixel === 0x0b));
  for (let y = 0; y < 7; y += 1) {
    for (let x = 0; x < 7; x += 1) {
      if (face[y][x] && pixels[y + 1][x + 1] === 0) pixels[y + 1][x + 1] = 1;
    }
  }

  const tile = Buffer.alloc(0x20);
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const pixel = pixels[y][x];
      const shift = 7 - x;
      tile[y * 2] |= (pixel & 1) << shift;
      tile[y * 2 + 1] |= ((pixel >>> 1) & 1) << shift;
      tile[0x10 + y * 2] |= ((pixel >>> 2) & 1) << shift;
      tile[0x10 + y * 2 + 1] |= ((pixel >>> 3) & 1) << shift;
    }
  }
  return tile;
}

function expandQuintetLz(source, start, length) {
  let byte = start + 2;
  let bit = 7;
  const stop = start + length;
  const readBits = (count) => {
    let value = 0;
    for (let index = 0; index < count; index += 1) {
      if (byte >= stop) throw new Error("Truncated Quintet LZ stream");
      value = (value << 1) | ((source[byte] >>> bit) & 1);
      bit -= 1;
      if (bit < 0) {
        byte += 1;
        bit = 7;
      }
    }
    return value;
  };

  const encodedLength = source.readUInt16LE(start);
  if (encodedLength === 0) return Buffer.from(source.subarray(start + 2, stop));
  const outputLength = encodedLength & 0x8000 ? 0x10000 - encodedLength : encodedLength;
  const output = Buffer.alloc(outputLength);
  const dictionary = Buffer.alloc(0x100, 0x20);
  let dictionaryWrite = 0xef;
  let outputWrite = 0;

  while (outputWrite < output.length) {
    if (readBits(1)) {
      const sample = readBits(8);
      output[outputWrite++] = sample;
      dictionary[dictionaryWrite] = sample;
      dictionaryWrite = (dictionaryWrite + 1) & 0xff;
      continue;
    }

    let dictionaryRead = readBits(8);
    const matchLength = readBits(4) + 2;
    for (let index = 0; index < matchLength && outputWrite < output.length; index += 1) {
      const sample = dictionary[dictionaryRead];
      dictionaryRead = (dictionaryRead + 1) & 0xff;
      output[outputWrite++] = sample;
      dictionary[dictionaryWrite] = sample;
      dictionaryWrite = (dictionaryWrite + 1) & 0xff;
    }
  }
  return output;
}

function compactQuintetLz(source) {
  const payload = [];
  let currentByte = 0;
  let usedBits = 0;
  const writeBits = (value, count) => {
    for (let bit = count - 1; bit >= 0; bit -= 1) {
      currentByte = (currentByte << 1) | ((value >>> bit) & 1);
      usedBits += 1;
      if (usedBits === 8) {
        payload.push(currentByte);
        currentByte = 0;
        usedBits = 0;
      }
    }
  };

  // The dictionary after a given output prefix is independent of how that
  // prefix was tokenized. Record every available match, then use dynamic
  // programming to choose the globally smallest 9-bit literals / 13-bit
  // matches. A greedy longest match can miss a better match one byte later.
  const matchStarts = new Uint16Array(source.length);
  const matchLengths = new Uint8Array(source.length);
  const dictionary = Buffer.alloc(0x100, 0x20);
  let dictionaryWrite = 0xef;
  for (let sourceRead = 0; sourceRead < source.length; sourceRead += 1) {
    const maximumLength = Math.min(17, source.length - sourceRead);
    if (maximumLength >= 2) {
      for (let candidate = 0; candidate < 0x100; candidate += 1) {
        // Simulate dictionary writes while probing so overlapping matches can
        // encode repeated bytes exactly as the game's decoder expands them.
        const probe = Buffer.from(dictionary);
        let probeRead = candidate;
        let probeWrite = dictionaryWrite;
        let length = 0;
        while (length < maximumLength && probe[probeRead] === source[sourceRead + length]) {
          const sample = probe[probeRead];
          probeRead = (probeRead + 1) & 0xff;
          probe[probeWrite] = sample;
          probeWrite = (probeWrite + 1) & 0xff;
          length += 1;
        }
        if (length > matchLengths[sourceRead]) {
          matchStarts[sourceRead] = candidate;
          matchLengths[sourceRead] = length;
          if (length === maximumLength) break;
        }
      }
    }
    dictionary[dictionaryWrite] = source[sourceRead];
    dictionaryWrite = (dictionaryWrite + 1) & 0xff;
  }

  const bitCosts = new Uint32Array(source.length + 1);
  const tokenLengths = new Uint8Array(source.length);
  for (let sourceRead = source.length - 1; sourceRead >= 0; sourceRead -= 1) {
    let bestCost = 9 + bitCosts[sourceRead + 1];
    let bestLength = 1;
    for (let length = 2; length <= matchLengths[sourceRead]; length += 1) {
      const cost = 13 + bitCosts[sourceRead + length];
      if (cost <= bestCost) {
        bestCost = cost;
        bestLength = length;
      }
    }
    bitCosts[sourceRead] = bestCost;
    tokenLengths[sourceRead] = bestLength;
  }

  let sourceRead = 0;
  while (sourceRead < source.length) {
    const length = tokenLengths[sourceRead];
    if (length === 1) {
      writeBits(1, 1);
      writeBits(source[sourceRead], 8);
    } else {
      writeBits(0, 1);
      writeBits(matchStarts[sourceRead], 8);
      writeBits(length - 2, 4);
    }
    sourceRead += length;
  }
  if (usedBits) payload.push(currentByte << (8 - usedBits));

  const header = Buffer.alloc(2);
  header.writeUInt16LE(source.length);
  return Buffer.concat([header, Buffer.from(payload)]);
}

function installInterpreterHooks(rom) {
  // TBL recursively renders a string chosen from a pointer table. The stock
  // handler preserves Y but assumes the nested string remains in the current
  // bank. Redirected English table entries can live in expansion banks, so
  // preserve and restore DB around that recursive interpreter call as well.
  const originalDialogTableHandler = Buffer.from(
    "b90000c8c88500b90000c8c8aabd00005a0a186500aabd0000a822589e84c2207a60",
    "hex",
  );
  if (!sourceRom.subarray(0x04a0f7, 0x04a119).equals(originalDialogTableHandler)) {
    throw new Error("Unexpected dialog TBL handler bytes");
  }
  Buffer.from(
    "b90000c8c88500b90000c8c8aabd00005a8b0a186500aabd0000a822589e84ab7a60",
    "hex",
  ).copy(rom, 0x04a0f7);

  const originalDialogHandler = Buffer.from("5a8bb9000048e220b9020048abc2207a22589e84ab7ac8c8c860", "hex");
  if (!sourceRom.subarray(0x049ff9, 0x04a013).equals(originalDialogHandler)) {
    throw new Error("Unexpected dialog STR handler bytes");
  }

  // Keep CF's stock recursive behavior so it restores the caller's data bank
  // and text cursor. Relocate the handler to expanded ROM to make room for the
  // two long-call trampolines, changing only its final RTS to RTL.
  rom.fill(0xea, 0x049ff9, 0x04a013);
  longCallTrampoline(DIALOG_REDIRECT_ROUTINE).copy(rom, 0x049ff9);
  Buffer.concat([
    originalDialogHandler.subarray(0, -1),
    Buffer.from([0x6b]),
  ]).copy(rom, DIALOG_REDIRECT_ROUTINE);

  // Console command 0C uses the second trampoline. Its redirect routine also
  // lives in the lower, code-only half of expanded bank D8.
  longCallTrampoline(CONSOLE_REDIRECT_ROUTINE).copy(rom, 0x049ffe);
  if (sourceRom.readUInt16LE(0x04acea) !== 0x0000) throw new Error("Console command 0C is not unused");
  rom.writeUInt16LE(0x9ffe, 0x04acea);

  const consoleRedirectRoutine = Buffer.from("e220b9020048c220b90000a8e2206848abc2206b", "hex");
  consoleRedirectRoutine.copy(rom, CONSOLE_REDIRECT_ROUTINE);

  // Console STR (02) renders a nested string from a 24-bit pointer. The stock
  // handler loads the pointer's bank into DB before it reads the pointer's
  // 16-bit address, so it reads that address from the target bank instead of
  // the caller's. Stock strings share bank 01, but a relocated English string
  // that calls a bank-01 panel jumps to garbage: robots 2 and 3's status
  // screens lost their boxes, labels, and names. Read both operands through
  // the caller's bank first, then switch DB and resume the stock handler.
  const consoleStrOperandStart = 0x04ad11;
  const consoleStrOperandEnd = 0x04ad1e;
  const originalConsoleStrOperands = Buffer.from("e220b9020048abc220b90000a8", "hex");
  if (!sourceRom.subarray(consoleStrOperandStart, consoleStrOperandEnd).equals(originalConsoleStrOperands)) {
    throw new Error("Unexpected console STR handler bytes");
  }
  const consoleStrOperandRoutine = Buffer.from("e220b9020048c220b90000a8ab6b", "hex");
  const routineEnd = CONSOLE_STR_OPERAND_ROUTINE + consoleStrOperandRoutine.length;
  if (!rom.subarray(CONSOLE_STR_OPERAND_ROUTINE, routineEnd).every((byte) => byte === 0xff)) {
    throw new Error("Console STR operand routine does not occupy free expanded ROM");
  }
  consoleStrOperandRoutine.copy(rom, CONSOLE_STR_OPERAND_ROUTINE);
  rom.fill(0xea, consoleStrOperandStart, consoleStrOperandEnd);
  longCallTrampoline(CONSOLE_STR_OPERAND_ROUTINE).subarray(0, 4).copy(rom, consoleStrOperandStart);
}

function installDialogPaletteHandler(rom) {
  // Dialogue PAL (C3) stores the new tilemap palette, then recolors every
  // tile from the cursor to the end of the box so the text that follows is
  // drawn in that color. Before recoloring, the stock handler runs the glyph
  // wrap check, which starts a new line whenever a glyph would not fit. At the
  // end of a full 26-column line, a palette change therefore broke the line
  // by itself: the line break that followed left a blank row, and on a box's
  // last line the forced break scrolled the first line out of view.
  //
  // Rewrite the handler in place so that a palette change never moves the
  // cursor. When the cursor is at the end of its line, recoloring starts at
  // the next line instead, and on the last line there is nothing left to
  // recolor (a later scroll gives the new line the current palette). The
  // stock half-tile alignment, recolor loop, tilemap upload, and one-frame
  // wait are unchanged.
  const start = 0x04a013;
  const end = 0x04a0cc;
  const originalHandler = Buffer.from(
    "aed20eb9000029ff00c85aeb0a0a9dc20e382057a6aed20ebdce0e890100f010a900009dce0ebdaa0e186901009d"
    + "aa0ebdaa0e4a8514bdba0e0a187db20e38e5148514bdae0e4a8518bdbe0e0a187db60e38e5184a8518bdae0e0a0a"
    + "0a0a0a48187db20e187db20e850068187daa0e48bdc20efa48e220bf01f07e29e303029f01f07ebf41f07e29e303"
    + "029f41f07ee8e8c614d0e2c220aed20ebdba0e0a8514a500186980008500aac618d0c868a901000cde0e203fac7a60",
    "hex",
  );
  if (!sourceRom.subarray(start, end).equals(originalHandler)) {
    throw new Error("Unexpected dialog PAL handler bytes");
  }
  const handler = Buffer.from([
    "aed20e b90000 29ff00 c8 5a eb 0a 0a 9dc20e", // read the palette, keep Y, store it at $0EC2
    "bdce0e 890100 f006 9ece0e feaa0e", // after a 12-pixel glyph, align to the next tile
    "bdaa0e 4a 8514 bdba0e 0a 18 7db20e 38 e514 8514", // $14 = tiles left on this line
    "bdae0e 4a 8518 bdbe0e 0a 18 7db60e 38 e518 4a 8518", // $18 = lines from here to the bottom
    "bdae0e 0a0a0a0a0a 48 18 7db20e 18 7db20e 8500 68 18 7daa0e", // $00 = line start, A = cursor
    "48 bdc20e fa 48", // X = cursor tile; push the palette for the loop
    "a514 f022 3020", // at or past the line end: begin with the next line
    "e220 bf01f07e 29e3 0302 9f01f07e bf41f07e 29e3 0302 9f41f07e e8 e8 c614 d0e2", // recolor
    "c220 aed20e bdba0e 0a 8514 a500 18 698000 8500 aa c618 d0c8", // advance to the next line
    "68 a90100 0cde0e 203fac 7a 60", // upload the tilemap, wait a frame, restore Y
  ].join("").replaceAll(" ", ""), "hex");
  if (handler.length > end - start) throw new Error("Dialog PAL handler does not fit its stock slot");
  rom.fill(0xea, start, end);
  handler.copy(rom, start);
}

function installRuntimeDefaults(rom) {
  const wordPatches = [
    [0x04b110, 0x0090, 0x0091, "default stereo sound"],
    [0x04b114, 0x0003, 0x0001, "default high message speed"],
    [0x04b118, 0x0003, 0x0001, "default high message-speed mirror"],
  ];
  for (const [offset, expected, replacement, description] of wordPatches) {
    if (sourceRom.readUInt16LE(offset) !== expected) {
      throw new Error(`Unexpected ${description} word at 0x${offset.toString(16).toUpperCase()}`);
    }
    rom.writeUInt16LE(replacement, offset);
  }
}

function installMenuLayoutFixes(rom) {
  // The combo panel redraws its third button label from the current control
  // mapping. Keep that live label aligned with R/L/X at console column 14.
  const comboButtonPositionOperand = 0x0bc73e;
  if (sourceRom.readUInt16LE(comboButtonPositionOperand) !== 0x01d6) {
    throw new Error("Unexpected combo button tilemap-position operand");
  }
  rom.writeUInt16LE(0x01dc, comboButtonPositionOperand);

  // The hand that marks where a held item will go adds this X offset to every
  // destination cell: each bag slot and the equipped slot alike. Changing it
  // moves the hand away from the slot it selects, so the English equipped-item
  // caption is sized to the stock slot position instead.
  const destinationCursorXOperand = 0x0bc2a1;
  if (rom.readUInt16LE(destinationCursorXOperand) !== 0x0008) {
    throw new Error("The item destination cursor X offset must keep its stock value");
  }
}

function installConsoleSelectorMirrors(rom) {
  // Several stock console commands store their selector address as a 16-bit
  // operand and therefore read it through the current data bank. Relocated
  // English strings run from banks 98-9F, so mirror the stock name/icon
  // selector words at the same address in each expansion bank. The allocator
  // reserves this range to keep relocated strings from overlapping it.
  const source = sourceRom.subarray(0x01e9d6, 0x01e9ea);
  for (let bank = 0x18; bank <= 0x1f; bank += 1) {
    source.copy(rom, (bank << 16) + CONSOLE_SELECTOR_START);
  }
}

function writeHeader(rom) {
  Buffer.from("SLAP STICK ENGLISH   ", "ascii").copy(rom, HEADER_OFFSET);
  rom[0xffd9] = 0x01;
  rom.fill(0x00, 0xffdc, 0xffe0);
  let checksum = 0x01fe;
  for (const byte of rom) checksum = (checksum + byte) & 0xffff;
  const complement = checksum ^ 0xffff;
  rom.writeUInt16LE(complement, 0xffdc);
  rom.writeUInt16LE(checksum, 0xffde);
}

function validateRom(rom) {
  const checksum = rom.readUInt16LE(0xffde);
  const complement = rom.readUInt16LE(0xffdc);
  if ((checksum ^ complement) !== 0xffff) throw new Error("Header checksum pair is invalid");
  let sum = 0;
  for (const byte of rom) sum = (sum + byte) & 0xffff;
  if (sum !== checksum) throw new Error(`ROM checksum mismatch: header ${checksum}, calculated ${sum}`);
  if (rom.subarray(HEADER_OFFSET, HEADER_OFFSET + 21).toString("ascii") !== "SLAP STICK ENGLISH   ") {
    throw new Error("Translated ROM title is invalid");
  }
}

function createIps(source, target) {
  const output = [Buffer.from("PATCH", "ascii")];
  const base = Buffer.alloc(target.length);
  source.copy(base);
  let cursor = 0;

  while (cursor < target.length) {
    if (target[cursor] === base[cursor]) {
      cursor += 1;
      continue;
    }

    const repeatLength = repeatedDifferenceLength(base, target, cursor, 0xffff);
    if (repeatLength >= 4) {
      const header = Buffer.alloc(8);
      header.writeUIntBE(cursor, 0, 3);
      header.writeUInt16BE(0, 3);
      header.writeUInt16BE(repeatLength, 5);
      header[7] = target[cursor];
      output.push(header);
      cursor += repeatLength;
      continue;
    }

    const start = cursor;
    cursor += 1;
    while (cursor < target.length && cursor - start < 0xffff && target[cursor] !== base[cursor]) {
      if (repeatedDifferenceLength(base, target, cursor, 0xffff) >= 4) break;
      cursor += 1;
    }
    const header = Buffer.alloc(5);
    header.writeUIntBE(start, 0, 3);
    header.writeUInt16BE(cursor - start, 3);
    output.push(header, target.subarray(start, cursor));
  }

  const footer = Buffer.alloc(6);
  footer.write("EOF", 0, "ascii");
  footer.writeUIntBE(target.length, 3, 3);
  output.push(footer);
  return Buffer.concat(output);
}

function repeatedDifferenceLength(base, target, start, maximum) {
  const byte = target[start];
  let length = 0;
  while (
    length < maximum
    && start + length < target.length
    && target[start + length] === byte
    && target[start + length] !== base[start + length]
  ) length += 1;
  return length;
}

function applyIps(source, patch) {
  if (patch.subarray(0, 5).toString("ascii") !== "PATCH") throw new Error("Bad IPS header");
  let cursor = 5;
  const writes = [];
  let finalSize = source.length;
  while (patch.subarray(cursor, cursor + 3).toString("ascii") !== "EOF") {
    const offset = patch.readUIntBE(cursor, 3);
    cursor += 3;
    const size = patch.readUInt16BE(cursor);
    cursor += 2;
    if (size === 0) {
      const runLength = patch.readUInt16BE(cursor);
      const value = patch[cursor + 2];
      cursor += 3;
      writes.push({ offset, data: Buffer.alloc(runLength, value) });
      finalSize = Math.max(finalSize, offset + runLength);
    } else {
      writes.push({ offset, data: patch.subarray(cursor, cursor + size) });
      cursor += size;
      finalSize = Math.max(finalSize, offset + size);
    }
  }
  cursor += 3;
  if (patch.length >= cursor + 3) finalSize = patch.readUIntBE(cursor, 3);
  const result = Buffer.alloc(finalSize);
  source.copy(result, 0, 0, Math.min(source.length, finalSize));
  for (const write of writes) write.data.copy(result, write.offset);
  return result;
}

function createBps(source, target) {
  const output = [Buffer.from("BPS1", "ascii")];
  output.push(encodeBpsNumber(source.length), encodeBpsNumber(target.length), encodeBpsNumber(0));
  let cursor = 0;
  while (cursor < target.length) {
    if (cursor < source.length && source[cursor] === target[cursor]) {
      const start = cursor;
      while (cursor < source.length && source[cursor] === target[cursor]) cursor += 1;
      output.push(encodeBpsNumber(((cursor - start - 1) << 2) | 0));
    } else {
      const start = cursor;
      cursor += 1;
      while (cursor < target.length && !(cursor < source.length && source[cursor] === target[cursor])) cursor += 1;
      output.push(encodeBpsNumber(((cursor - start - 1) << 2) | 1), target.subarray(start, cursor));
    }
  }
  const sourceCrc = uint32le(crc32(source));
  const targetCrc = uint32le(crc32(target));
  output.push(sourceCrc, targetCrc);
  const withoutPatchCrc = Buffer.concat(output);
  return Buffer.concat([withoutPatchCrc, uint32le(crc32(withoutPatchCrc))]);
}

function applyBps(source, patch) {
  if (patch.subarray(0, 4).toString("ascii") !== "BPS1") throw new Error("Bad BPS header");
  if (crc32(patch.subarray(0, -4)) !== patch.readUInt32LE(patch.length - 4)) throw new Error("Bad BPS patch CRC");
  const state = { cursor: 4 };
  const sourceSize = decodeBpsNumber(patch, state);
  const targetSize = decodeBpsNumber(patch, state);
  const metadataSize = decodeBpsNumber(patch, state);
  if (sourceSize !== source.length) throw new Error("BPS source size mismatch");
  state.cursor += metadataSize;
  const target = Buffer.alloc(targetSize);
  let outputOffset = 0;
  let sourceRelative = 0;
  let targetRelative = 0;
  while (outputOffset < targetSize) {
    const action = decodeBpsNumber(patch, state);
    const type = action & 3;
    const length = (action >>> 2) + 1;
    if (type === 0) {
      source.copy(target, outputOffset, outputOffset, outputOffset + length);
      outputOffset += length;
    } else if (type === 1) {
      patch.copy(target, outputOffset, state.cursor, state.cursor + length);
      state.cursor += length;
      outputOffset += length;
    } else if (type === 2) {
      sourceRelative += decodeBpsSigned(patch, state);
      source.copy(target, outputOffset, sourceRelative, sourceRelative + length);
      sourceRelative += length;
      outputOffset += length;
    } else {
      targetRelative += decodeBpsSigned(patch, state);
      for (let index = 0; index < length; index += 1) target[outputOffset++] = target[targetRelative++];
    }
  }
  if (crc32(source) !== patch.readUInt32LE(patch.length - 12)) throw new Error("Bad BPS source CRC");
  if (crc32(target) !== patch.readUInt32LE(patch.length - 8)) throw new Error("Bad BPS target CRC");
  return target;
}

function encodeBpsNumber(value) {
  const output = [];
  while (true) {
    const byte = value & 0x7f;
    value >>>= 7;
    if (value === 0) {
      output.push(byte | 0x80);
      return Buffer.from(output);
    }
    output.push(byte);
    value -= 1;
  }
}

function decodeBpsNumber(buffer, state) {
  let value = 0;
  let shift = 1;
  while (true) {
    const byte = buffer[state.cursor++];
    value += (byte & 0x7f) * shift;
    if (byte & 0x80) return value;
    shift <<= 7;
    value += shift;
  }
}

function decodeBpsSigned(buffer, state) {
  const value = decodeBpsNumber(buffer, state);
  return (value & 1) ? -(value >>> 1) : (value >>> 1);
}

function crc32(buffer) {
  if (!crcTable) {
    crcTable = Array.from({ length: 256 }, (_, index) => {
      let value = index;
      for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
      return value >>> 0;
    });
  }
  let crc = 0xffffffff;
  for (const byte of buffer) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

function uint32le(value) {
  const output = Buffer.alloc(4);
  output.writeUInt32LE(value >>> 0);
  return output;
}
