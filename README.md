![HTML5 Badge](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=fff&style=flat) ![CSS3 Badge](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=fff&style=flat) ![JavaScript Badge](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=000&style=flat) [![Discord](https://img.shields.io/badge/Discord-Chat?style=flat&logo=discord&logoColor=white&color=blue)](https://warframetools.com/discord/KQ6uQqY6gK)


# Warframe Drop Chance Search Web App

A simple, client-side web application to search Warframe's official drop tables, built with Vite for optimized performance.

## Pages Updates

The hosted version of this application checks Digital Extremes' official drop tables once a day. When DE publishes new drop tables, the data is updated and the site is redeployed automatically. If nothing changed, nothing is redeployed.

## Description

This tool makes Digital Extremes' [official PC drop tables](https://www.warframe.com/droptables) searchable. Type an item, mission, relic, or enemy name to see every table it appears in, along with the rotation, rarity, and drop chance.

The drop tables are imported into the project ahead of time, so searches run entirely in your browser and never contact DE's servers. The application is built using HTML, CSS, vanilla JavaScript, and is processed with Vite for an optimized production build.

## Features

* **Instant Search:**
    * Results update as you type.
    * Every word must match, so `serration` finds every source of Serration and `serration mars` narrows it to Mars.
    * Matches search item names, mission/source names, rotations, bounty stages, and rarities.
    * Matching text is highlighted.
    * Large result sets load in pages with a "Show more results" button.
* **Exact Item Card:** Searching a full item name (e.g. `Caustic Severity`) shows one card for that item: its overall drop chance, then every source with its chance and the effective chance (source drop chance × row chance). Partial matches and non-item queries fall back to the normal table results.
* **Clickable Names:** Item and source names in result tables are buttons — clicking one fills the search box with that name and jumps to its results (e.g. a mod name → its item card, an enemy → its drop tables).
* **Wiki Link:** The item card's title, mission tables and mission sources have an external-link arrow that opens the Warframe Wiki page in a new tab (item name for items, node name for missions, e.g. `Mercury/Apollodorus (Survival)` → `Apollodorus`). Arrows appear only for pages the wiki actually has: the daily update checks every candidate against the wiki and stores the result in `drops.json`, so pageless entries (Railjack `Mk I–IV` parts, sigils, scenes, sortie `Return:` payouts…) get no arrow.
* **Browse Mode:** With no search, every drop table category (Missions, Relics, Bounties, Mod Drops by Source, etc.) is shown as a collapsible section.
    * **Collapsible Sections:** Each category can be expanded or collapsed. Expanded sections are remembered.
* **Drop Table Details:**
    * Rotations (A/B/C) and bounty stages are shown as headings within each table.
    * Rarity is color-coded (Common, Uncommon, Rare, Legendary).
    * "By source" tables show the source's overall drop chance (e.g., "Mod Drop Chance: 3.00%").
* **Automatic Data Updates:**
    * A GitHub Action downloads the drop tables once a day from DE's official link, `https://www.warframe.com/droptables`, which redirects to wherever DE currently hosts the page.
    * The data is only committed and redeployed when it actually changes.
    * If a download looks wrong (for example, DE changes the page layout), the existing data is kept.
* **Modal Options Menu:**
    * A hamburger icon (☰) on the top right opens a modal menu.
    * **Expand All / Collapse All:** Buttons to open or close every section at once.
* **Customizable Theme:**
    * Toggle between a dark mode (default) and a light mode.
    * Theme preference is saved locally and shared with the [Task Checklist](https://warframetools.com/Task-Checklist/).
* **Dynamic Background:**
    * Features a daily rotating background image, loaded via CSS for better performance.
* **User-Friendly Error Handling:**
    * Displays clear error messages if issues occur (e.g., the drop data fails to load).
    * Includes a "Copy" button in the error display for easy reporting.
* **Performance Optimizations:**
    * **Vite Build Process:** The application is built using Vite, which optimizes and bundles JavaScript and CSS, including filename hashing for efficient cache-busting.
    * **Lazy Rendering:** Sections are only rendered when expanded, and search results are rendered in pages, so the full drop tables load quickly.
    * **Self-Hosted Fonts:** The "Inter" font is self-hosted to reduce external dependencies and improve load times.
* **Footer Information:** Includes links to relevant resources (WarframeTools, GitHub, License, Official Drop Tables, Warframe Wiki), app version, and the date of DE's last drop table update.

## How to Use

There are a few ways to use the Warframe Drop Chance Search:

1.  **Live Site (Recommended for most users):**
    * Go directly to the deployed site: [https://warframetools.com/Drop-Chance-Search/](https://warframetools.com/Drop-Chance-Search/)
    * This version is built and optimized with Vite for the best performance.

2.  **Fork and Deploy Your Own:**
    * **Fork this repository** to your own GitHub account.
    * Enable GitHub Pages for your forked repository (Settings > Pages).
        * Set the "Build and deployment" source to **"GitHub Actions"**. The included workflows will build and deploy the site.
    * Run the **Update Drop Tables** workflow once from the Actions tab to import the first set of drop data and deploy the site. After that, it runs daily on its own and redeploys whenever DE's drop tables change.
    * Code changes are deployed when you publish a release, or by running **Build with Vite and Deploy to Pages** manually from the Actions tab.
    * You will then have your own live, optimized version that you control.

3.  **Download and Run Source Locally (for `file:///` execution):**
    * Go to the [Releases page](https://github.com/warframe-tools/Drop-Chance-Search/releases) of this repository.
    * Download the `Drop-Chance-Search-[VERSION].html`
    * Open the `Drop-Chance-Search-[VERSION].html` file in your favorite browser! This version has been specifically prepared by the GitHub Action to work well when opened via `file:///`.
    * Note: the drop data is included in the file, so it will not update until you download a newer release.

4.  **Develop or Run Source with a Local Server (Recommended for Developers):**
    * Clone the repository: `git clone https://github.com/warframe-tools/Drop-Chance-Search.git`
    * Navigate into the project directory: `cd Drop-Chance-Search`
    * Install dependencies: `npm install`
    * Import the drop tables: `npm run update-drops`
        * This downloads DE's drop tables and saves them to `sources/data/drops.json`. Run it again any time to refresh the data.
        * To parse a saved copy of the page instead: `npm run update-drops -- --file ./drops.html`
    * Run the development server: `npm run dev`
        * This will open the app, usually at `http://localhost:5173/Drop-Chance-Search/`, with hot module replacement and other development features.
    * To run a local version of the production build:
        * `npm run build`
        * `npm run preview` (this will serve the `pages` folder, usually at `http://localhost:4173/Drop-Chance-Search/`)

## Contributing

See [our contributing guidelines](CONTRIBUTING.md) for details on how to submit feedback, feature requests, bug reports, and pull requests.

## Credits

* **Drop Data:** [Digital Extremes' official drop tables](https://www.warframe.com/droptables)
* **Design:** Based on the [Warframe Task Checklist](https://github.com/warframe-tools/Task-Checklist).
* **Vite:** [vite.dev](https://vite.dev/)
* **Inter Font:** Self-hosted. (https://fonts.google.com/specimen/Inter)
* **Heroicons:** [heroicons.com](https://heroicons.com/)
* [sanitize.css](https://www.npmjs.com/package/sanitize.css)
* [Vitest](https://vitest.dev/) for automated testing tools.

## Disclaimer

This is an unofficial fan-made tool. Warframe and all related assets are the intellectual property of Digital Extremes Ltd. This project is not affiliated with, endorsed by, or sponsored by Digital Extremes Ltd.

Drop data comes from Digital Extremes' official drop tables, which DE provides with no guarantees and which may not cover every source in the game.

> [!NOTE]
> The warframetools.com website uses [**Cloudflare Analytics**](https://www.cloudflare.com/web-analytics/) to view privacy friendly analytics information for visitors. You are free to use a tracker blocker, and it will not affect the tool from working. If you are not comfortable with this, please download and use it locally, or fork the repository and host it yourself on your own [Github Pages](https://pages.github.com/).

## License

This project is licensed under the **GNU General Public License v3.0 (GPLv3)**. See the [LICENSE](https://github.com/warframe-tools/Drop-Chance-Search?tab=GPL-3.0-1-ov-file) file for details.
