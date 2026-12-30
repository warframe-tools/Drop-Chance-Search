// --- sources/js/app.js ---
import { buildIndex, search, findItemCard, wikiPageName, wikiItemName, wikiUrl, highlight, escapeHtml, rarityClass, formatChance } from "./search.js";
import * as svgIcons from "./icons.js";

// --- Configuration ---
// Array of background div IDs (must match IDs in sources/index.html)
const dailyBackgroundImageIds = [
    "bg-image-0",
    "bg-image-1",
    "bg-image-2",
    "bg-image-3",
    "bg-image-4",
];

export const APP_VERSION = "2.0";
const GIT_COMMIT_HASH_LONG = import.meta.env.VITE_GIT_COMMIT_HASH || "";
const GIT_COMMIT_HASH = GIT_COMMIT_HASH_LONG.slice(0, 7);
const THEME_STORAGE_KEY = "warframeChecklistTheme"; // shared with Task Checklist
const EXPANDED_STORAGE_KEY = "warframeDropSearchExpanded_format1";
const SEARCH_DEBOUNCE_MS = 150;
const GROUPS_PER_PAGE = 150; // search result tables rendered per "Show more" click
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

// --- DOM Elements (defined after DOMContentLoaded) ---
let bodyElement, themeToggleButton, hamburgerButton, optionsMenu, expandAllButton, collapseAllButton,
    errorDisplayElement, errorMessageElement, errorCloseButton, errorCopyButton, appVersionElement,
    gitHashElement, dataVersionElement, searchInput, searchClearButton, resultSummary, container,
    showMoreButton, backgroundDivs = [];

// --- State Variables ---
let currentTheme = "dark";
let dropIndex = { sections: [] };
let totalRowCount = 0;
let currentResult = null; // null = browsing (no search)
let showingItemCard = false; // exact item name card instead of browse/search sections
let renderedGroupCount = 0;
let debounceTimer;
let expandedSections = new Set();

// --- Function Definitions ---
function initializeDOMElements() {
    bodyElement = document.body;
    themeToggleButton = document.getElementById("theme-toggle-button");
    hamburgerButton = document.getElementById("hamburger-button");
    optionsMenu = document.getElementById("options-menu");
    expandAllButton = document.getElementById("expand-all-button");
    collapseAllButton = document.getElementById("collapse-all-button");
    errorDisplayElement = document.getElementById("error-display");
    errorMessageElement = document.getElementById("error-message");
    errorCloseButton = document.getElementById("error-close-button");
    errorCopyButton = document.getElementById("error-copy-button");
    appVersionElement = document.querySelector(".version-text");
    gitHashElement = document.querySelector(".git-hash-text");
    dataVersionElement = document.querySelector(".warframe-version-text");
    searchInput = document.getElementById("search-input");
    searchClearButton = document.getElementById("search-clear");
    resultSummary = document.getElementById("result-summary");
    container = document.getElementById("checklist-container");
    showMoreButton = document.getElementById("show-more");

    backgroundDivs = [];
    dailyBackgroundImageIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            backgroundDivs.push(el);
        } else {
            console.warn(`Background image container with ID '${id}' not found.`);
        }
    });
}

function displayError(message) {
    if (!errorDisplayElement || !errorMessageElement) { return; }
    console.error("Displaying Error:", message);
    errorMessageElement.textContent = message;
    errorDisplayElement.classList.add("visible");
    if (errorCopyButton) { errorCopyButton.textContent = "Copy"; }
}

function hideError() {
    if (!errorDisplayElement) { return; }
    errorDisplayElement.classList.remove("visible");
    errorMessageElement.textContent = "";
    if (errorCopyButton) { errorCopyButton.textContent = "Copy"; }
}

function setCopyButtonText(text) {
    if (errorCopyButton) { errorCopyButton.textContent = text; }
    setTimeout(() => {
        if (errorCopyButton) { errorCopyButton.textContent = "Copy"; }
    }, 2000);
}

function copyErrorToClipboard() {
    const errorMessage = errorMessageElement.textContent;
    if (!errorMessage || !navigator.clipboard) {
        console.warn("Clipboard API not available or no error message to copy.");
        setCopyButtonText("Failed");
        return;
    }
    navigator.clipboard.writeText(errorMessage).then(() => {
        setCopyButtonText("Copied!");
    }).catch((err) => {
        console.error("Failed to copy error message: ", err);
        setCopyButtonText("Failed");
    });
}

function applyTheme(theme) {
    if (!bodyElement) { return; }
    bodyElement.classList.toggle("light-mode", theme === "light");
    currentTheme = theme;
}

function handleThemeToggle() {
    const newTheme = currentTheme === "light" ? "dark" : "light";
    applyTheme(newTheme);
    try {
        localStorage.setItem(THEME_STORAGE_KEY, newTheme);
    } catch (e) {
        console.error("Could not save theme preference:", e);
        displayError("Could not save theme preference.");
    }
}

function loadThemePreference() {
    currentTheme = bodyElement.classList.contains("light-mode") ? "light" : "dark";
}

function setDailyBackground() {
    if (backgroundDivs.length === 0) { return; }
    const now = new Date();
    const dayOfYear = Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 0)) / MILLISECONDS_PER_DAY);
    const imageIndex = dayOfYear % backgroundDivs.length;
    backgroundDivs.forEach((div, index) => {
        div.style.display = (index === imageIndex) ? "block" : "none";
    });
}

function loadExpandedSections() {
    try {
        const saved = JSON.parse(localStorage.getItem(EXPANDED_STORAGE_KEY) || "[]");
        expandedSections = new Set(Array.isArray(saved) ? saved : []);
    } catch {
        expandedSections = new Set();
    }
}

function saveExpandedSections() {
    try {
        localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify([...expandedSections]));
    } catch (e) {
        console.warn("Could not save expanded sections:", e);
    }
}

function plural(n, one, many = `${one}s`) {
    return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

// --- Rendering ---
function renderRows(rows, terms, isMission) {
    let html = "";
    let lastSub = null;
    for (const [sub, name, rarity, chance, extra] of rows) {
        if (sub && sub !== lastSub) {
            html += `<tr class="sub-row"><td colspan="4">${highlight(sub, terms)}</td></tr>`;
        }
        lastSub = sub;
        const extraCell = extra ? `Source chance ${escapeHtml(extra)}` : "";
        const nameCell = `<button class="name-link" type="button" data-search="${escapeHtml(name)}">${highlight(name, terms)}</button>`
            + rowWikiLink(name, isMission);
        html += "<tr>"
            + `<td class="col-name">${nameCell}</td>`
            + `<td class="col-extra">${extraCell}</td>`
            + `<td class="col-rarity ${rarityClass(rarity)}">${highlight(rarity, terms)}</td>`
            + `<td class="col-chance">${formatChance(chance)}</td>`
            + "</tr>";
    }
    return html;
}

/** Arrow link that opens a Warframe Wiki page in a new tab. */
function wikiLink(pageName, label) {
    return `<a class="item-wiki-link" href="${wikiUrl(pageName)}" target="_blank" rel="noopener noreferrer"`
        + ` aria-label="${escapeHtml(label || pageName)} on the Warframe Wiki" title="Open on the Warframe Wiki">`
        + `${svgIcons.externalLinkIcon}</a>`;
}

/** The canonical wiki page for a name, or "" when the wiki has no such page. */
function wikiPageFor(pageName) {
    return dropIndex.wikiPages[pageName] || "";
}

/** Arrow link when (and only when) the wiki has that page. */
function wikiLinkIfExists(pageName, label) {
    const page = wikiPageFor(pageName);
    return page ? wikiLink(page, label) : "";
}

/** Arrow link for a mission table's group title, only when the name looks like "Planet/Node (Type)". */
function groupWikiLink(groupName) {
    if (!groupName.includes("/") || !/\)\s*(Extra)?$/.test(groupName)) {
        return "";
    }
    const page = wikiPageName(groupName);
    return page ? wikiLinkIfExists(page, page) : "";
}

/** Item-card source rows: missions link to their node page, anything else (enemy, item) to its own name. */
function sourceWikiLink(sourceName) {
    return groupWikiLink(sourceName)
        || wikiLinkIfExists(wikiItemName(sourceName), wikiItemName(sourceName));
}

/** Arrow link for a drop table row's item name: missions use the node page, items the base item page. */
function rowWikiLink(itemName, isMission) {
    if (isMission && itemName.includes("/")) {
        return groupWikiLink(itemName);
    }
    const base = wikiItemName(itemName);
    return wikiLinkIfExists(base, base);
}

function renderGroup(group, terms, sectionId) {
    const note = group.note ? `<span class="group-note">${escapeHtml(group.note)}</span>` : "";
    const isMission = sectionId === "missionRewards";
    const wiki = isMission ? groupWikiLink(group.name) : "";
    return "<div class=\"drop-group\">"
        + `<div class="group-header"><h3 class="group-name">${highlight(group.name, terms)}${wiki}</h3>${note}</div>`
        + `<table class="drop-table"><tbody>${renderRows(group.rows, terms, isMission)}</tbody></table>`
        + "</div>";
}

/** Builds a section with the same markup as Task Checklist's sections. */
function makeSection(section, countText, expanded) {
    const contentId = `${section.id}-content`;
    const sectionElement = document.createElement("section");
    sectionElement.id = `${section.id}-section`;
    sectionElement.dataset.sectionId = section.id;
    sectionElement.innerHTML = `<h2 class="section-toggle" aria-expanded="${expanded}" aria-controls="${contentId}">`
        + `<span>${escapeHtml(section.title)} <span class="reset-time-local">(${escapeHtml(countText)})</span></span>`
        + `<button class="collapse-btn" type="button" aria-label="Toggle ${escapeHtml(section.title)}">${svgIcons.collapseIcon}</button>`
        + "</h2>"
        + `<div id="${contentId}" class="section-content${expanded ? "" : " collapsed"}"><div></div></div>`;
    return sectionElement;
}

function setSectionExpanded(sectionElement, expanded) {
    sectionElement.querySelector(".section-toggle").setAttribute("aria-expanded", expanded);
    sectionElement.querySelector(".section-content").classList.toggle("collapsed", !expanded);
}

/** Browse view: section bodies are only rendered the first time they're expanded. */
function fillBrowseSection(sectionElement) {
    const body = sectionElement.querySelector(".section-content > div");
    if (body.dataset.rendered === "true") { return; }
    const section = dropIndex.sections.find((s) => s.id === sectionElement.dataset.sectionId);
    if (!section) { return; }
    body.innerHTML = section.groups.map((g) => renderGroup(g, [], section.id)).join("");
    body.dataset.rendered = "true";
}

function renderBrowse() {
    currentResult = null;
    showingItemCard = false;
    showMoreButton.hidden = true;
    container.innerHTML = "";

    if (dropIndex.sections.length === 0) {
        resultSummary.textContent = "";
        container.innerHTML = "<div class=\"empty-state\">No drop data has been imported yet. Run <code>npm run update-drops</code>.</div>";
        return;
    }

    const fragment = document.createDocumentFragment();
    for (const section of dropIndex.sections) {
        const expanded = expandedSections.has(section.id);
        const sectionElement = makeSection(section, plural(section.groups.length, "table"), expanded);
        if (expanded) { fillBrowseSection(sectionElement); }
        fragment.appendChild(sectionElement);
    }
    container.appendChild(fragment);
    resultSummary.textContent = `Showing all ${dropIndex.sections.length} drop table categories `
        + `(${totalRowCount.toLocaleString()} drops). Expand a category or start typing to search.`;
}

/** Search view: exact item name -> one card with the item, overall chance and every source. */
function renderItemCard(item, terms) {
    container.innerHTML = "";
    showMoreButton.hidden = true;

    const rarity = item.rarity
        ? ` <span class="item-rarity ${rarityClass(item.rarity)}">${escapeHtml(item.rarity)}</span>`
        : "";
    const overall = item.overall === null ? "—" : formatChance(item.overall);
    const title = `<span class="item-title">${highlight(item.name, terms)}${rarity}</span>`
        + (item.wikiPage ? wikiLink(item.wikiPage, item.name) : "");

    // A note like "Mod Drop Chance: 6.00%" is shown once per source group.
    let rows = "";
    let lastSub = null;
    let lastSource = null;
    for (const entry of item.entries) {
        if (entry.sub && entry.sub !== lastSub) {
            rows += `<tr class="sub-row"><td colspan="4">${highlight(entry.sub, terms)}</td></tr>`;
        }
        lastSub = entry.sub;
        const showSource = entry.source !== lastSource;
        lastSource = entry.source;
        const note = entry.note && showSource ? `<span class="group-note">${escapeHtml(entry.note)}</span>` : "";
        const wiki = showSource ? sourceWikiLink(entry.source) : "";
        const source = showSource
            ? `<button class="name-link" type="button" data-search="${escapeHtml(entry.source)}">${highlight(entry.source, terms)}</button>${wiki}`
            : "";
        rows += "<tr>"
            + `<td class="col-name">${source}${note}</td>`
            + `<td class="col-rarity ${rarityClass(entry.rarity)}">${highlight(entry.rarity, terms)}</td>`
            + `<td class="col-chance">${formatChance(entry.chance)}</td>`
            + `<td class="col-chance">${formatChance(entry.effective)}</td>`
            + "</tr>";
    }

    container.innerHTML = `<div class="item-card">`
        + `<div class="item-header">`
        + `<h2 class="item-name">${title}</h2>`
        + `<div class="item-overall"><span class="item-overall-label">Overall drop chance</span>`
        + `<span class="item-overall-value">${overall}</span></div>`
        + "</div>"
        + `<table class="drop-table item-table"><thead><tr>`
        + "<th>Source</th><th>Rarity</th><th>Chance</th><th>Effective</th>"
        + "</tr></thead><tbody>" + rows + "</tbody></table>"
        + `<p class="item-caption">Overall is the chance of getting the item from at least one source `
        + `(1 − Π(1 − p)); effective multiplies the row chance by the source's drop chance.</p>`
        + "</div>";
}

/** Search view: matching sections expanded, tables rendered a page at a time. */
function renderSearchPage() {
    const { sections, terms } = currentResult;
    const start = renderedGroupCount;
    const end = start + GROUPS_PER_PAGE;
    let seen = 0;

    for (const section of sections) {
        const sectionStart = seen;
        seen += section.groups.length;
        if (seen <= start || sectionStart >= end) { continue; }

        let sectionElement = container.querySelector(`[data-section-id="${CSS.escape(section.id)}"]`);
        if (!sectionElement) {
            const rowCount = section.groups.reduce((n, g) => n + g.rows.length, 0);
            sectionElement = makeSection(section, plural(rowCount, "match", "matches"), true);
            container.appendChild(sectionElement);
        }
        const from = Math.max(start - sectionStart, 0);
        const to = Math.min(end - sectionStart, section.groups.length);
        const html = section.groups.slice(from, to).map((g) => renderGroup(g, terms, section.id)).join("");
        sectionElement.querySelector(".section-content > div").insertAdjacentHTML("beforeend", html);
    }

    renderedGroupCount = Math.min(end, currentResult.totalGroups);
    const remaining = currentResult.totalGroups - renderedGroupCount;
    showMoreButton.hidden = remaining <= 0;
    showMoreButton.textContent = `Show more results (${plural(remaining, "more table")})`;
}

function runSearch() {
    const query = searchInput.value;
    searchClearButton.hidden = query.length === 0;

    const result = search(dropIndex, query);
    if (!result) {
        renderBrowse();
        return;
    }

    const item = findItemCard(dropIndex, query);
    if (item) {
        currentResult = null;
        showingItemCard = true;
        resultSummary.textContent = `${plural(item.entries.length, "source")} for ${item.name}.`;
        renderItemCard(item, result.terms);
        return;
    }

    showingItemCard = false;
    currentResult = result;
    renderedGroupCount = 0;
    container.innerHTML = "";

    if (result.totalRows === 0) {
        resultSummary.textContent = "";
        container.innerHTML = `<div class="empty-state">No drops found for “${escapeHtml(query.trim())}”.</div>`;
        showMoreButton.hidden = true;
        return;
    }

    resultSummary.textContent = `${plural(result.totalRows, "matching drop")} in `
        + `${plural(result.totalGroups, "table")} across ${plural(result.sections.length, "category", "categories")}.`;
    renderSearchPage();
}

/** Fills the search box with a clicked item/source name and shows its results. */
function handleNameLinkClick(event) {
    const link = event.target.closest(".name-link");
    if (!link) { return; }
    const query = link.dataset.search || "";
    if (!query) { return; }
    searchInput.value = query;
    runSearch();
    searchInput.focus();
    container.scrollIntoView({ block: "start", behavior: "smooth" });
}

function handleSectionToggle(event) {
    const header = event.target.closest(".section-toggle");
    if (!header) { return; }
    const sectionElement = header.closest("section");
    const isExpanded = header.getAttribute("aria-expanded") === "true";
    if (!isExpanded && !currentResult && !showingItemCard) { fillBrowseSection(sectionElement); }
    setSectionExpanded(sectionElement, !isExpanded);

    if (!currentResult && !showingItemCard) { // only remember browse-mode state
        if (isExpanded) {
            expandedSections.delete(sectionElement.dataset.sectionId);
        } else {
            expandedSections.add(sectionElement.dataset.sectionId);
        }
        saveExpandedSections();
    }
}

function setAllSections(expanded) {
    if (!currentResult && !showingItemCard) {
        expandedSections = expanded ? new Set(dropIndex.sections.map((s) => s.id)) : new Set();
        saveExpandedSections();
    }
    container.querySelectorAll("section").forEach((sectionElement) => {
        if (expanded && !currentResult && !showingItemCard) { fillBrowseSection(sectionElement); }
        setSectionExpanded(sectionElement, expanded);
    });
    optionsMenu.close();
}

async function loadDropData() {
    // Data is bundled into the build by `npm run update-drops`; no requests to DE at search time.
    const { default: data } = await import("../data/drops.json");
    dropIndex = buildIndex(data);
    totalRowCount = dropIndex.sections.reduce((n, s) => n + s.groups.reduce((m, g) => m + g.rows.length, 0), 0);
    if (dataVersionElement) {
        dataVersionElement.textContent = `Drop Tables Updated ${data.lastUpdate || "(unknown)"}`;
    }
}

export async function loadAndInitializeApp() {
    initializeDOMElements();
    hideError();
    loadThemePreference();
    loadExpandedSections();
    setDailyBackground();

    if (appVersionElement) { appVersionElement.textContent = APP_VERSION; }
    if (gitHashElement) {
        gitHashElement.textContent = GIT_COMMIT_HASH || "dev";
        if (GIT_COMMIT_HASH_LONG) {
            gitHashElement.href = `https://github.com/warframe-tools/Drop-Chance-Search/tree/${GIT_COMMIT_HASH_LONG}`;
        }
    }

    // Setup event listeners
    themeToggleButton?.addEventListener("click", handleThemeToggle);
    hamburgerButton?.addEventListener("click", () => { optionsMenu.showModal(); });
    expandAllButton?.addEventListener("click", () => setAllSections(true));
    collapseAllButton?.addEventListener("click", () => setAllSections(false));
    errorCloseButton?.addEventListener("click", hideError);
    errorCopyButton?.addEventListener("click", copyErrorToClipboard);
    container.addEventListener("click", handleSectionToggle);
    container.addEventListener("click", handleNameLinkClick);
    showMoreButton.addEventListener("click", () => { if (currentResult) { renderSearchPage(); } });

    searchInput.addEventListener("input", () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(runSearch, SEARCH_DEBOUNCE_MS);
    });
    searchInput.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            searchInput.value = "";
            runSearch();
        }
    });
    searchClearButton.addEventListener("click", () => {
        searchInput.value = "";
        runSearch();
        searchInput.focus();
    });

    for (const dialog of document.getElementsByTagName("dialog")) {
        // clicking inside the dialog's top-level div does nothing
        dialog.querySelector(":scope > div").addEventListener("click", (e) => {
            e.stopPropagation();
        });
        // clicking the close button...
        dialog.querySelector(":scope .menu-close-button").addEventListener("click", () => {
            dialog.close();
        });
        // clicking anywhere else on the dialog (i.e., the ::backdrop) will close it
        dialog.addEventListener("click", () => {
            dialog.close();
        });
    }

    await loadDropData();
    searchInput.disabled = false;
    searchInput.focus();
    runSearch();

    console.log(`Warframe Drop Chance Search Initialized (v${APP_VERSION} (${GIT_COMMIT_HASH || "dev"})).`);
}

// --- Initialization ---
document.addEventListener("DOMContentLoaded", () => {
    loadAndInitializeApp().catch((error) => {
        console.error("Critical Error during app.js initialization:", error);
        resultSummary.textContent = "";
        displayError("Failed to load drop table data. Try refreshing the page.");
    });
});
