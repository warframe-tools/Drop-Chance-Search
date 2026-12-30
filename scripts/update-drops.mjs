#!/usr/bin/env node
/**
 * Downloads DE's official drop table page once and stores it as
 * sources/data/drops.json so the app never hits DE's servers at search time.
 *
 * The download starts at DE's official link (https://www.warframe.com/droptables),
 * which redirects to wherever DE currently hosts the page. If DE moves the page,
 * the redirect follows it automatically. The last known direct URL is only used
 * as a fallback if the official link fails.
 *
 * Usage:
 *   npm run update-drops
 *   npm run update-drops -- --file ./local-copy.html   (parse a saved copy)
 *
 * Exit codes: 0 = written/unchanged, 1 = failure (existing JSON left untouched)
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parseDropTables, countRows } from "./parse-drops.mjs";
import { wikiCandidateNames } from "../sources/js/search.js";

export const OFFICIAL_URL = "https://www.warframe.com/droptables";
export const FALLBACK_URL = "https://warframe-web-assets.nyc3.cdn.digitaloceanspaces.com/uploads/cms/hnfvc0o3jnfvc873njb03enrf56.html";
const WIKI_API = "https://wiki.warframe.com/api.php";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT = path.resolve(here, "../sources/data/drops.json");
const HEADERS = { "User-Agent": "Drop-Chance-Search updater (github.com/warframe-tools/Drop-Chance-Search)" };

// Sanity floor: DE's page has tens of thousands of rows. If we parse far fewer,
// the page layout probably changed and we should not overwrite good data.
const MIN_ROWS = 1000;
// Max HTML-level redirects to follow (HTTP 3xx redirects are followed by fetch itself).
const MAX_PAGE_REDIRECTS = 3;

/**
 * Finds a redirect written into the page itself (meta refresh or JavaScript)
 * rather than sent as an HTTP redirect. Returns an absolute URL or null.
 */
export function findPageRedirect(html, baseUrl) {
    const patterns = [
        /<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'][^"']*url\s*=\s*([^"'\s>]+)/i,
        /(?:window\.|document\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i,
        /location\.replace\(\s*["']([^"']+)["']\s*\)/i,
    ];
    for (const re of patterns) {
        const m = re.exec(html);
        if (m) {
            try {
                return new URL(m[1], baseUrl).href;
            } catch {
                return null;
            }
        }
    }
    return null;
}

async function download(startUrl) {
    let url = startUrl;
    for (let hop = 0; hop <= MAX_PAGE_REDIRECTS; hop++) {
        const res = await fetch(url, { headers: HEADERS, redirect: "follow" });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} ${res.statusText} from ${res.url || url}`);
        }
        const html = await res.text();
        if (/<table\b/i.test(html)) {
            return { html, finalUrl: res.url || url };
        }
        const next = findPageRedirect(html, res.url || url);
        if (!next || next === url) {
            throw new Error(`No drop tables found at ${res.url || url}`);
        }
        url = next;
    }
    throw new Error(`Too many redirects starting from ${startUrl}`);
}

async function getHtml() {
    const fileFlag = process.argv.indexOf("--file");
    if (fileFlag !== -1 && process.argv[fileFlag + 1]) {
        const file = process.argv[fileFlag + 1];
        return { html: await readFile(file, "utf8"), finalUrl: OFFICIAL_URL };
    }
    try {
        const result = await download(OFFICIAL_URL);
        console.log(`Downloaded from ${OFFICIAL_URL} -> ${result.finalUrl}`);
        if (result.finalUrl !== FALLBACK_URL) {
            console.log(`Note: DE's page has moved. Consider updating FALLBACK_URL to ${result.finalUrl}`);
        }
        return result;
    } catch (err) {
        console.warn(`Official link failed (${err.message}). Trying fallback URL...`);
        const result = await download(FALLBACK_URL);
        console.log(`Downloaded from fallback ${result.finalUrl}`);
        return result;
    }
}

async function readExisting() {
    try {
        return JSON.parse(await readFile(OUTPUT, "utf8"));
    } catch {
        return null;
    }
}

/**
 * Queries the wiki for the given page names in batches of 50 and returns a map
 * { candidate -> canonical page title } for every title that exists (following
 * redirects, e.g. "Forma Blueprint" -> "Forma", and case fixes like
 * "On-Lyne Cd" -> "On-Lyne CD"). Titles that have no page are left out.
 */
export async function lookupWikiPages(candidateNames) {
    const pages = {};
    for (let offset = 0; offset < candidateNames.length; offset += 50) {
        const batch = candidateNames.slice(offset, offset + 50);
        const url = `${WIKI_API}?action=query&format=json&redirects=1&titles=${batch.map(encodeURIComponent).join("|")}`;
        let json = null;
        let lastError = null;
        for (let attempt = 0; attempt < 3 && !json; attempt++) {
            try {
                const response = await fetch(url, { headers: HEADERS });
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`);
                }
                json = await response.json();
            } catch (err) {
                lastError = err;
                await new Promise((resolve) => setTimeout(resolve, 1000));
            }
        }
        if (!json?.query) {
            throw new Error(`Wiki lookup failed for batch at offset ${offset}: ${lastError || "no query in response"}`, { cause: lastError });
        }
        const query = json.query;
        const foundTitles = Object.values(query.pages || {})
            .filter((page) => page.missing === undefined)
            .map((page) => page.title);
        const missing = new Set(
            Object.values(query.pages || {})
                .filter((page) => page.missing !== undefined)
                .map((page) => page.title),
        );
        // API responses rename titles before checking (normalization) and follow
        // redirects; walk the chain to find where each candidate ended up.
        const renamed = new Map((query.normalized || []).map((entry) => [entry.from, entry.to]));
        const redirected = new Map((query.redirects || []).map((entry) => [entry.from, entry.to]));
        for (const candidate of batch) {
            let title = renamed.get(candidate) || candidate;
            const seen = new Set();
            while (redirected.has(title) && !seen.has(title)) {
                seen.add(title);
                title = redirected.get(title);
            }
            if (!missing.has(title)) {
                pages[candidate] = title;
                continue;
            }
            // The wiki can differ from DE in letter case mid-title ("On-Lyne Cd"
            // vs "On-lyne CD"), which is not a redirect. Match case-insensitively.
            const titleLower = title.toLowerCase();
            const casematch = foundTitles.find((found) => found.toLowerCase() === titleLower);
            if (casematch) {
                pages[candidate] = casematch;
            }
        }
        await new Promise((resolve) => setTimeout(resolve, 120));
    }
    return pages;
}

/** Returns the previous wikiPages map, or null if the JSON has none yet. */
function previousWikiPages(existing) {
    return existing?.wikiPages && typeof existing.wikiPages === "object" ? existing.wikiPages : null;
}

async function main() {
    const { html, finalUrl } = await getHtml();
    const parsed = parseDropTables(html);
    const stats = countRows(parsed);

    if (stats.rows < MIN_ROWS) {
        throw new Error(
            `Parsed only ${stats.rows} rows (expected >= ${MIN_ROWS}). `
            + "DE may have changed the page layout. Existing data left unchanged.",
        );
    }

    const existing = await readExisting();
    const sameData = existing
        && existing.lastUpdate === parsed.lastUpdate
        && JSON.stringify(existing.sections) === JSON.stringify(parsed.sections);

    // Which wiki pages the arrows link to. Fresh lookup when the tables changed
    // or the map is missing/stale (candidates changed); on lookup failure fall
    // back to the previous map so arrows survive a hiccup.
    let wikiPages = previousWikiPages(existing);
    let wikiPagesNote = "kept previous";
    if (!wikiPages || !sameData) {
        try {
            const candidates = wikiCandidateNames(parsed);
            wikiPages = await lookupWikiPages(candidates);
            wikiPagesNote = `${Object.keys(wikiPages).length} pages`;
        } catch (err) {
            if (!wikiPages) {
                throw new Error(`Wiki lookup failed and no previous map exists: ${err.message}`, { cause: err });
            }
            console.warn(`Wiki lookup failed (${err.message}); keeping previous wikiPages.`);
        }
    }

    const sameWikiPages = JSON.stringify(previousWikiPages(existing) || {}) === JSON.stringify(wikiPages);
    if (sameData && sameWikiPages) {
        console.log(`No changes (DE last update: ${parsed.lastUpdate || "unknown"}).`);
        return;
    }

    const output = {
        source: OFFICIAL_URL,
        resolvedUrl: finalUrl,
        lastUpdate: parsed.lastUpdate,
        fetchedAt: new Date().toISOString(),
        wikiPages,
        sections: parsed.sections,
    };

    await writeFile(OUTPUT, JSON.stringify(output));
    console.log(
        `Wrote ${path.relative(process.cwd(), OUTPUT)}: `
        + `${stats.sections} sections, ${stats.groups} groups, ${stats.rows} rows, `
        + `wiki pages ${wikiPagesNote} `
        + `(DE last update: ${parsed.lastUpdate || "unknown"}).`,
    );
}

// Only run when executed directly (not when imported by tests).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch((err) => {
        console.error(err.message || err);
        process.exit(1);
    });
}
