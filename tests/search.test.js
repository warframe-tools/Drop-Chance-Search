import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseDropTables } from '../scripts/parse-drops.mjs';
import { buildIndex, search, highlight, rarityClass, formatChance } from '../sources/js/search.js';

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
