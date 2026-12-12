import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseDropTables, decodeEntities } from '../scripts/parse-drops.mjs';

const html = readFileSync(new URL('./fixtures/sample-drops.html', import.meta.url), 'utf8');
const data = parseDropTables(html);
const section = (id) => data.sections.find((s) => s.id === id);

describe('parseDropTables', () => {
    it('reads the last update date', () => {
        expect(data.lastUpdate).toBe('10 December, 2026');
    });

    it('ignores headings without a table (disclaimer, table of contents)', () => {
        expect(data.sections[0].id).toBe('missionRewards');
        expect(data.sections.some((s) => /disclaimer|contents/i.test(s.title))).toBe(false);
    });

    it('parses mission rotations', () => {
        const missions = section('missionRewards');
        expect(missions.title).toBe('Missions');
        expect(missions.groups[0].name).toBe('Mercury/Apollodorus (Survival)');
        expect(missions.groups[0].rows[2]).toEqual(['Rotation B', 'Serration', 'Rare', 7.69, '']);
        expect(missions.groups).toHaveLength(2);
    });

    it('parses relic tables', () => {
        expect(section('relicRewards').groups[0].rows[1]).toEqual(['', 'Forma Blueprint', 'Common', 25.33, '']);
    });

    it('combines bounty rotation and stage', () => {
        const rows = section('cetusRewards').groups[0].rows;
        expect(rows[0][0]).toBe('Rotation A · Stage 1');
        expect(rows[1][0]).toBe('Rotation A · Final Stage');
    });

    it('keeps the source drop chance note on by-source tables', () => {
        const g = section('modByAvatar').groups[0];
        expect(g.name).toBe('Elite Lancer');
        expect(g.note).toBe('Mod Drop Chance: 3.00%');
    });

    it('skips column label rows and keeps source chance on by-item tables', () => {
        const g = section('modByDrop').groups[0];
        expect(g.rows).toEqual([['', 'Elite Lancer', 'Uncommon', 7.56, '3.00%']]);
    });

    it('decodes entities', () => {
        expect(section('sortieRewards').groups[0].rows[1][1]).toBe('Lex Prime & Co');
        expect(decodeEntities('&#39;&#x41;&amp;')).toBe("'A&");
    });
});