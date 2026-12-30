import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseDropTables } from '../scripts/parse-drops.mjs';
import { buildIndex, search, findItemCard, effectiveChance, combineChances, wikiPageName, wikiItemName, wikiUrl, highlight, rarityClass, formatChance } from '../sources/js/search.js';

const html = readFileSync(new URL('./fixtures/sample-drops.html', import.meta.url), 'utf8');
const index = buildIndex(parseDropTables(html));

describe('search', () => {
    it('returns null for an empty query (browse mode)', () => {
        expect(search(index, '   ')).toBeNull();
    });

    it('finds an item across sections', () => {
        const r = search(index, 'accelerated blast');
        expect(r.sections.map((s) => s.id)).toEqual(['modByAvatar', 'modByDrop']);
        expect(r.totalRows).toBe(2);
    });

    it('matching a group name returns the whole table', () => {
        const r = search(index, 'apollodorus');
        expect(r.totalRows).toBe(3);
    });

    it('requires all terms', () => {
        expect(search(index, 'apollodorus serration').totalRows).toBe(1);
        expect(search(index, 'apollodorus forma').totalRows).toBe(0);
    });
});

describe('item card', () => {
    const data = parseDropTables(html);

    it('finds only the exact item name, not partial matches', () => {
        const card = findItemCard(buildIndex(data), 'accelerated blast');
        expect(card).not.toBeNull();
        expect(card.entries).toHaveLength(1);
        expect(card.entries[0].source).toBe('Elite Lancer');
        expect(card.entries[0].note).toBe('Mod Drop Chance: 3.00%');
        expect(card.entries[0].effective).toBeCloseTo(7.56 * 0.03);
        expect(card.overall).toBeCloseTo(7.56 * 0.03);
        expect(findItemCard(buildIndex(data), 'accelerated')).toBeNull();
    });

    it('multiplies the row chance by the source drop chance note', () => {
        expect(effectiveChance(14.29, 6)).toBeCloseTo(0.8574);
        expect(effectiveChance(7.56, null)).toBe(7.56);
        // above 100% the note is several rolls
        expect(effectiveChance(77.44, 200)).toBeCloseTo(94.91, 1);
    });

    it('combines sources as 1 - product(1 - p)', () => {
        expect(combineChances([50, 50])).toBeCloseTo(75);
        expect(combineChances([])).toBeNull();
    });

    it('returns null for queries that are not an item name', () => {
        expect(findItemCard(buildIndex(data), '')).toBeNull();
        expect(findItemCard(buildIndex(data), 'mercury')).toBeNull();
    });
});

describe('wiki links', () => {
    it('turns a mission table name into its node page', () => {
        expect(wikiPageName('Mercury/Apollodorus (Survival)')).toBe('Apollodorus');
        expect(wikiPageName('Event: Mercury/Neruda (Caches)')).toBe('Neruda');
        expect(wikiPageName('Venus/Bifrost Echo (Skirmish) Extra')).toBe('Bifrost Echo');
        expect(wikiPageName('Saturn/(Variant) Cephalon Capture (Conclave)')).toBe('Cephalon Capture');
    });

    it('passes plain item names through unchanged', () => {
        expect(wikiPageName('Caustic Severity')).toBe('Caustic Severity');
        expect(wikiPageName("Hell's Chamber")).toBe("Hell's Chamber");
    });

    it('uses the mission type for event routes between two places', () => {
        expect(wikiPageName('Event: Fornax/Elder Rustgarden To Lastbloom Lounge (Racket)')).toBe('Racket');
        expect(wikiPageName('Event: Fornax/Manifold 90-Bf To Elder Rustgarden (Survival)')).toBe('Survival');
        expect(wikiPageName('Event: Fornax/Manifold 90-Bf To Lastbloom Lounge (Mayhem)')).toBe('Mayhem');
    });

    it('builds the wiki URL with underscores', () => {
        expect(wikiUrl('Caustic Severity')).toBe('https://wiki.warframe.com/w/Caustic_Severity');
    });

    it('reduces stack sizes and caches to the base resource page', () => {
        expect(wikiItemName('100 Endo')).toBe('Endo');
        expect(wikiItemName('750X Circuits')).toBe('Circuits');
        expect(wikiItemName('240X Polymer Bundle')).toBe('Polymer Bundle');
        expect(wikiItemName('2,000 Credits Cache')).toBe('Credits');
        expect(wikiItemName('5X 10,000 Credits Cache')).toBe('Credits');
        expect(wikiItemName('15,000 Credits')).toBe('Credits');
        expect(wikiItemName('3 Day Affinity Booster')).toBe('Affinity Booster');
        expect(wikiItemName('Caustic Severity')).toBe('Caustic Severity');
    });

    it('drops "Relic" so the link goes to the relic page', () => {
        expect(wikiItemName('Lith G15 Relic')).toBe('Lith G15');
        expect(wikiItemName('Lith G15 Relic (Radiant)')).toBe('Lith G15');
        expect(wikiItemName('Meso V18 Relic')).toBe('Meso V18');
    });

    it('links blueprints to the item page and drops part suffixes', () => {
        expect(wikiItemName('Vondar Blueprint')).toBe('Vondar');
        expect(wikiItemName('2X Forma Blueprint')).toBe('Forma');
        expect(wikiItemName('Trinity Prime Systems Blueprint')).toBe('Trinity Prime');
        expect(wikiItemName('Rhino Chassis Blueprint')).toBe('Rhino');
        expect(wikiItemName('Xiphos Fuselage Blueprint')).toBe('Xiphos');
        expect(wikiItemName('Equinox Day Chassis Blueprint')).toBe('Equinox');
        expect(wikiItemName('Lato Vandal Barrel Blueprint')).toBe('Lato Vandal');
        // a loose component (no "Blueprint") is its own item, so keep it intact
        expect(wikiItemName('Lato Vandal Barrel')).toBe('Lato Vandal Barrel');
    });

    it('matches the wiki title casing for small words and roman numerals', () => {
        expect(wikiItemName('Bane Of Orokin')).toBe('Bane of Orokin');
        expect(wikiItemName('Lavan Engines Mk Ii')).toBe('Lavan Engines Mk II');
        expect(wikiItemName('Vargeet Ii Ruhang Blueprint')).toBe('Vargeet II Ruhang');
    });
});

describe('helpers', () => {
    it('highlights and escapes', () => {
        expect(highlight('<Serration>', ['serr'])).toBe('&lt;<mark>Serr</mark>ation&gt;');
    });
    it('rarity class', () => {
        expect(rarityClass('Ultra Rare')).toBe('rarity-ultra-rare');
    });
    it('formats chance', () => {
        expect(formatChance(7.69)).toBe('7.69%');
        expect(formatChance(null)).toBe('—');
    });
});
