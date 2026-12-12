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
    return { sections };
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
