// Pure search helpers (no DOM) so they can be unit tested with Vitest.

/**
 * Flattens drops.json into a searchable index.
 * Each row gets a lowercase haystack that includes its section, group,
 * group note, sub-heading (rotation/stage), item name and rarity, so a query
 * like "apollodorus" returns the whole mission table while "serration"
 * returns only matching rows across every table.
 */
export function buildIndex(data) {
    const sections = (data && Array.isArray(data.sections) ? data.sections : []).map((section) => ({
        id: section.id,
        title: section.title,
        groups: section.groups.map((group) => {
            const groupText = `${section.title} ${group.name} ${group.note || ''}`.toLowerCase();
            return {
                name: group.name,
                note: group.note || '',
                rows: group.rows,
                haystacks: group.rows.map((row) =>
                    `${groupText} ${row[0]} ${row[1]} ${row[2]}`.toLowerCase(),
                ),
            };
        }),
    }));
    // Canonical wiki page per link target; the updater filled this from the wiki.
    // A missing entry means the page does not exist, so the app shows no arrow.
    const wikiPages = (data && typeof data.wikiPages === 'object' && data.wikiPages !== null)
        ? data.wikiPages
        : {};
    return { sections, wikiPages };
}

export function parseQuery(query) {
    return String(query || '')
        .toLowerCase()
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean);
}

/**
 * Returns sections -> groups -> matching rows, preserving DE's original order.
 * All terms must match (AND). Empty query returns null (caller shows full view).
 */
export function search(index, query) {
    const terms = parseQuery(query);
    if (terms.length === 0) {
        return null;
    }

    const results = [];
    let totalRows = 0;
    let totalGroups = 0;

    for (const section of index.sections) {
        const groups = [];
        for (const group of section.groups) {
            const rows = [];
            for (let i = 0; i < group.rows.length; i++) {
                const hay = group.haystacks[i];
                if (terms.every((t) => hay.includes(t))) {
                    rows.push(group.rows[i]);
                }
            }
            if (rows.length > 0) {
                groups.push({ name: group.name, note: group.note, rows });
                totalRows += rows.length;
            }
        }
        if (groups.length > 0) {
            results.push({ id: section.id, title: section.title, groups });
            totalGroups += groups.length;
        }
    }

    return { terms, sections: results, totalRows, totalGroups };
}

/** Lowercases and collapses whitespace so names compare reliably. */
export function normalizeName(text) {
    return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Wiki page name for a mission/drop-source group like
 * "Event: Mercury/Neruda (Caches) Extra" -> "Neruda". Strips the event flag,
 * the trailing "(Type) Extra" suffix and the "Planet/" prefix.
 *
 * Event routes can ferry you between two locations
 * ("Event: Fornax/Elder Rustgarden To Lastbloom Lounge (Racket)"); those have
 * no single node page, so the mission type in parentheses is the page.
 */
export function wikiPageName(groupName) {
    let name = String(groupName || '').trim();
    name = name.replace(/^Event:\s*/i, '');
    name = name.replace(/\s*Extra\s*$/i, '');
    const type = /\(([^()]+)\)\s*$/.exec(name);
    // drop trailing parenthesised labels: "(Caches)", "(Skirmish) Extra" already gone
    let previous;
    do {
        previous = name;
        name = name.replace(/\s*\([^()]*\)\s*$/, '');
    } while (name !== previous);
    if (name.includes('/')) {
        name = name.slice(name.lastIndexOf('/') + 1);
    }
    name = name.replace(/^\(Variant\)\s*/i, '').trim();
    if (/\s+To\s+/i.test(name) && type) {
        return type[1].trim();
    }
    return name;
}

/** Full Warframe Wiki URL for a page name. */
export function wikiUrl(pageName) {
    return `https://wiki.warframe.com/w/${encodeURIComponent(String(pageName).trim().replace(/ /g, '_'))}`;
}

// Trailing words that name a part of the item rather than the item itself:
// "Trinity Prime Systems Blueprint" belongs on the Trinity Prime page.
const PART_SUFFIX = / (Chassis|Neuroptics|Systems|Fuselage|Harness|Wings|Carapace|Helmet|Barrel|Receiver|Stock|Blade|Hilt|Handle|Ornament|Guard|Pouch|Stars|Engines|Avionics|Glove|Gauntlet|Aspect|Cerebrum|Band|Boot|Buckle|Chain|Disc|Grip|Link|Lower Limb|Upper Limb|Head|Blades|Motor|Rivet|Subcortex|Core|String)$/i;

// Capitalised English "small words" not at the start of a name:
// "Bane Of Orokin" -> "Bane of Orokin", but "The Countessa Comic" keeps its "The".
const SMALL_WORDS = /(?<!^)(?<![A-Za-z])(Of|The|And|To|In|On|For|With|From)(?![A-Za-z])/g;

/**
 * Base wiki page for an item name.
 *   "100 Endo" -> "Endo"
 *   "2,000 Credits Cache" -> "Credits"
 *   "3 Day Affinity Booster" -> "Affinity Booster"
 *   "Lith G15 Relic", "Lith G15 Relic (Radiant)" -> "Lith G15"   (relic pages drop "Relic")
 *   "Vondar Blueprint" -> "Vondar"                               (blueprints live on the item page)
 *   "Trinity Prime Systems Blueprint" -> "Trinity Prime"         (parts drop their suffix)
 *   "Bane Of Orokin" -> "Bane of Orokin"                         (wiki uses sentence case)
 */
export function wikiItemName(itemName) {
    let name = String(itemName || '').trim();
    name = name.replace(/^\d+\s*Day\s+/i, '');
    let previous;
    do {
        previous = name;
        name = name.replace(/^\d[\d,]*\s*(?:[xX×]\s*)?(?=\S)/, '').trim();
    } while (name !== previous);
    name = name.replace(/\s+Cache$/i, '').trim();
    // "Lith G15 Relic", "Lith G15 Relic (Radiant)" -> "Lith G15"
    name = name.replace(/\s+Relic(\s+\([^()]*\))?$/i, '').trim();
    if (/\sBlueprint$/i.test(name)) {
        name = name.replace(/\s+Blueprint$/i, '').trim();
        do {
            previous = name;
            name = name.replace(PART_SUFFIX, '').trim();
        } while (name !== previous);
        // Equinox Day Chassis / Equinox Night Systems -> Equinox
        name = name.replace(/\s+(Day|Night)$/i, '').trim();
    }
    // "Mk Ii" -> "Mk II"
    name = name.replace(/\bIi\b/g, 'II').replace(/\bIii\b/g, 'III').replace(/\bIv\b/g, 'IV');
    // First letter of the name keeps its case; later small words go lowercase
    // ("Bane Of Orokin" -> "Bane of Orokin", "The Countessa Comic" unchanged).
    const lowered = name.replace(SMALL_WORDS, (word) => word.toLowerCase());
    return lowered.trim();
}

// "Mod Drop Chance: 6.00%" -> 6, or null when the note has no percentage.
export function noteChance(note) {
    const match = /([\d.]+)\s*%/.exec(note || '');
    return match ? parseFloat(match[1]) : null;
}

/**
 * Every wiki page name the app could link to for this data: item names from
 * every non-"by item" row, mission tables and item-card sources. The updater
 * checks these against the wiki in batches; the app only shows an arrow when
 * the computed page is in the resulting wikiPages map.
 */
export function wikiCandidateNames(data) {
    const candidates = new Set();
    for (const section of data.sections) {
        const isByItem = /ByDrop$/.test(section.id);
        if (isByItem) {
            continue;
        }
        for (const group of section.groups) {
            for (const row of group.rows) {
                candidates.add(wikiItemName(row[1]));
            }
            if (section.id === 'missionRewards') {
                candidates.add(wikiPageName(group.name));
            } else {
                // Enemy / mod source / item group names, used by the item card's
                // source column ("Sump Grenadier", "Kuat (Caches) elephants"...).
                candidates.add(wikiItemName(group.name));
            }
        }
    }
    return [...candidates].filter(Boolean).sort();
}

/**
 * The item's real chance from one source. A group note such as
 * "Mod Drop Chance: 6.00%" is the chance the source drops anything from that
 * table, so the row's chance is multiplied by it. Notes above 100% mean
 * several drops (e.g. "Resource Drop Chance: 200%"), i.e. repeated rolls.
 */
export function effectiveChance(chance, notePercent) {
    if (chance === null || chance === undefined || Number.isNaN(chance)) {
        return null;
    }
    if (notePercent === null || notePercent === undefined) {
        return chance;
    }
    if (notePercent > 100) {
        return (1 - Math.pow(1 - chance / 100, notePercent / 100)) * 100;
    }
    return chance * notePercent / 100;
}

/** Chance that at least one of the independent sources drops the item: 1 - Π(1 - p). */
export function combineChances(chances) {
    let none = 1;
    let used = 0;
    for (const chance of chances) {
        if (chance === null || chance === undefined || Number.isNaN(chance)) {
            continue;
        }
        none *= 1 - Math.min(Math.max(chance, 0), 100) / 100;
        used++;
    }
    return used === 0 ? null : (1 - none) * 100;
}

/**
 * Collects every drop-table row for an item whose name is exactly the query.
 * The "by item" sections (modByDrop, blueprintByDrop, resourceByDrop) repeat
 * the "by source" tables, so they are skipped. Returns null when the query is
 * not a full item name, so callers fall back to the normal search.
 */
export function findItemCard(index, query) {
    const wanted = normalizeName(query);
    if (!wanted) {
        return null;
    }

    const entries = [];
    const seen = new Set();
    let name = '';

    for (const section of index.sections) {
        if (/ByDrop$/.test(section.id)) {
            continue;
        }
        for (const group of section.groups) {
            const notePct = noteChance(group.note);
            for (const row of group.rows) {
                if (normalizeName(row[1]) !== wanted) {
                    continue;
                }
                const key = [section.id, group.name, row[0], row[2], row[3], group.note].join('|');
                if (seen.has(key)) {
                    continue;
                }
                seen.add(key);
                name = name || row[1];
                entries.push({
                    sectionId: section.id,
                    sectionTitle: section.title,
                    source: group.name,
                    sub: row[0],
                    rarity: row[2],
                    chance: row[3],
                    note: group.note,
                    effective: effectiveChance(row[3], notePct),
                });
            }
        }
    }

    if (entries.length === 0) {
        return null;
    }

    const rarities = new Set(entries.map((e) => e.rarity).filter(Boolean));
    return {
        name,
        rarity: rarities.size === 1 ? [...rarities][0] : '',
        overall: combineChances(entries.map((e) => e.effective)),
        entries,
        wikiPage: index.wikiPages[wikiItemName(name)] || '',
    };
}

export function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Escapes text and wraps any query term matches in <mark>. */
export function highlight(text, terms) {
    const safe = String(text);
    if (!terms || terms.length === 0) {
        return escapeHtml(safe);
    }
    const pattern = new RegExp(
        `(${[...terms].sort((a, b) => b.length - a.length).map(escapeRegExp).join('|')})`,
        'gi',
    );
    return safe
        .split(pattern)
        .map((part, i) => (i % 2 === 1 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
        .join('');
}

export function rarityClass(rarity) {
    const slug = String(rarity || '')
        .toLowerCase()
        .replace(/[^a-z]+/g, '-')
        .replace(/^-|-$/g, '');
    return slug ? `rarity-${slug}` : '';
}

export function formatChance(chance) {
    if (chance === null || chance === undefined || Number.isNaN(chance)) {
        return '—';
    }
    return `${Number(chance).toFixed(2)}%`;
}
