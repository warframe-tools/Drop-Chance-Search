/**
 * Parser for Digital Extremes' official Warframe drop table HTML page.
 *
 * Output format (kept compact because the full table is large):
 * {
 *   lastUpdate: "10 December, 2026",       // as printed on DE's page
 *   sections: [
 *     {
 *       id: "missionRewards",
 *       title: "Missions",
 *       groups: [
 *         {
 *           name: "Mercury/Apollodorus (Survival)",
 *           note: "Mod Drop Chance: 3.00%",   // optional
 *           rows: [
 *             // [subHeading, itemName, rarity, chancePercent, extra]
 *             ["Rotation A", "2,000 Credits Cache", "Common", 50, ""]
 *           ]
 *         }
 *       ]
 *     }
 *   ]
 * }
 *
 * No dependencies: DE's page is machine-generated and very regular,
 * so a small tolerant tokenizer is enough and keeps the project lean.
 */

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const isHex = code[1] === 'x' || code[1] === 'X';
      const num = parseInt(code.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isFinite(num) ? String.fromCodePoint(num) : match;
    }
    const named = NAMED_ENTITIES[code.toLowerCase()];
    return named === undefined ? match : named;
  });
}

export function cleanText(html) {
  let stripped = html;
  let previous;
  do {
    previous = stripped;
    stripped = stripped.replace(/<[^>]*>/g, '');
  } while (stripped !== previous);

  return decodeEntities(stripped)
    .replace(/\s+/g, ' ')
    .trim();
}

// "Rare (7.69%)" -> { rarity: "Rare", chance: 7.69 }
const RARITY_CHANCE_RE = /^(.*?)\s*\(\s*([\d.]+)\s*%\s*\)$/;
// "3.00%" -> 3
const PLAIN_PERCENT_RE = /^([\d.]+)\s*%$/;
// "Mod Drop Chance: 3.00%", "Blueprint/Item Drop Chance: 2.50%", etc.
const DROP_CHANCE_NOTE_RE = /drop chance\s*:\s*[\d.]+\s*%/i;
const ROTATION_RE = /^rotation\s+[a-z0-9]+$/i;
const STAGE_RE = /^(final\s+stage|stage\s+.+|completion.*)$/i;
const COLUMN_LABELS = new Set([
  'source',
  'chance',
  'item',
  'mod',
  'blueprint/item',
  'resource',
  'sigil',
]);

function isColumnLabelRow(texts) {
  if (texts.length < 2) {
    return false;
  }
  return texts.every((t) => {
    const lower = t.toLowerCase();
    return COLUMN_LABELS.has(lower) || /drop chance$/i.test(t);
  });
}

function parseCells(rowHtml) {
  const cells = [];
  const cellRe = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = cellRe.exec(rowHtml)) !== null) {
    cells.push({ tag: m[1].toLowerCase(), text: cleanText(m[2]) });
  }
  return cells;
}

function parseTable(sectionTitle, tableHtml) {
  const groups = [];
  let group = null;
  let rotation = '';
  let stage = '';

  const ensureGroup = () => {
    if (!group) {
      group = { name: sectionTitle, rows: [] };
      groups.push(group);
    }
    return group;
  };

  const startGroup = (name, note) => {
    group = { name, rows: [] };
    if (note) {
      group.note = note;
    }
    groups.push(group);
    rotation = '';
    stage = '';
  };

  const subHeading = () => [rotation, stage].filter(Boolean).join(' · ');

  const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRe.exec(tableHtml)) !== null) {
    const cells = parseCells(rowMatch[1]);
    const nonEmpty = cells.filter((c) => c.text !== '');
    if (nonEmpty.length === 0) {
      continue; // blank spacer row
    }

    const headerCells = nonEmpty.filter((c) => c.tag === 'th');
    if (headerCells.length > 0) {
      const texts = headerCells.map((c) => c.text);

      if (isColumnLabelRow(texts)) {
        continue;
      }

      const noteIdx = texts.findIndex((t) => DROP_CHANCE_NOTE_RE.test(t));
      if (noteIdx !== -1 && texts.length > 1) {
        const name = texts.find((_, i) => i !== noteIdx);
        startGroup(name, texts[noteIdx]);
        continue;
      }

      const text = texts.join(' ');
      if (ROTATION_RE.test(text)) {
        rotation = text;
        stage = '';
        continue;
      }
      if (STAGE_RE.test(text)) {
        stage = text;
        continue;
      }

      startGroup(text);
      continue;
    }

    // Data row (td only)
    const texts = nonEmpty.map((c) => c.text);
    let rarity = '';
    let chance = null;
    let extra = '';
    const names = [];

    for (const t of texts) {
      const rc = RARITY_CHANCE_RE.exec(t);
      if (rc && chance === null) {
        rarity = rc[1];
        chance = parseFloat(rc[2]);
        continue;
      }
      const pp = PLAIN_PERCENT_RE.exec(t);
      if (pp) {
        // A bare percentage is the source's own drop chance in "by item" tables,
        // or the item chance when no rarity is given.
        if (extra === '') {
          extra = t;
        }
        continue;
      }
      names.push(t);
    }

    if (chance === null && extra !== '') {
      chance = parseFloat(extra);
      extra = '';
    }

    if (chance === null && names.length === 1) {
      // Some tables put stage labels in plain cells.
      if (STAGE_RE.test(names[0]) || ROTATION_RE.test(names[0])) {
        if (ROTATION_RE.test(names[0])) {
          rotation = names[0];
          stage = '';
        } else {
          stage = names[0];
        }
        continue;
      }
    }

    if (names.length === 0) {
      continue;
    }

    ensureGroup().rows.push([
      subHeading(),
      names.join(' — '),
      rarity,
      chance === null ? null : chance,
      extra,
    ]);
  }

  return groups.filter((g) => g.rows.length > 0);
}

export function parseDropTables(html) {
  const lastUpdateMatch = /Last Update:\s*(?:<[^>]*>\s*)*([^<]+)/i.exec(html);
  const lastUpdate = lastUpdateMatch ? cleanText(lastUpdateMatch[1]) : '';

  // Each <h3> is matched on its own. A section only counts if a <table> comes
  // right after its own heading. Before this, a heading with no table (DE's
  // disclaimer / table of contents) was swallowed into the next real section's title.
  const sections = [];
  const headingRe = /<h3\b([^>]*)>([\s\S]*?)<\/h3>/gi;
  const tableAfterRe = /\s*<table\b[^>]*>([\s\S]*?)<\/table>/iy;
  let m;
  while ((m = headingRe.exec(html)) !== null) {
    tableAfterRe.lastIndex = headingRe.lastIndex;
    const t = tableAfterRe.exec(html);
    if (!t) {
      continue; // heading with no table directly after it (disclaimer, TOC, etc.)
    }
    const idMatch = /\bid\s*=\s*"([^"]*)"/i.exec(m[1]);
    const title = cleanText(m[2]).replace(/:\s*$/, '');
    const id = idMatch ? idMatch[1] : title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const groups = parseTable(title, t[1]);
    if (groups.length > 0) {
      sections.push({ id, title, groups });
    }
    headingRe.lastIndex = tableAfterRe.lastIndex;
  }

  return { lastUpdate, sections };
}

export function countRows(data) {
  let rows = 0;
  let groups = 0;
  for (const s of data.sections) {
    groups += s.groups.length;
    for (const g of s.groups) {
      rows += g.rows.length;
    }
  }
  return { sections: data.sections.length, groups, rows };
}