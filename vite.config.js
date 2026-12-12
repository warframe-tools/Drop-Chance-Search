// vite.config.js
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { execSync } from "node:child_process";

// Same as Task Checklist: shown in the footer. Falls back to "" outside a git repo.
try {
    process.env.VITE_GIT_COMMIT_HASH = execSync("git rev-parse HEAD").toString().trim(); // only updated on vite restart
} catch {
    process.env.VITE_GIT_COMMIT_HASH = "";
}

// `npm run build`          -> pages/   (GitHub Pages, assets split)
// `npm run build-release`  -> release/ (one self-contained HTML file, works from file:///)
export default defineConfig(({ mode }) => ({
    root: "sources",
    base: mode === "release" ? "./" : "/Drop-Chance-Search/",
    cacheDir: "../.vite",

    json: {
        // Large JSON is much faster to load as JSON.parse("...") than as a JS object literal.
        stringify: true,
    },

    plugins: [
        mode === "release" ? viteSingleFile({ removeViteModuleLoader: true }) : null,
    ],

    build: {
        outDir: mode === "release" ? "../release" : "../pages",
        emptyOutDir: true,
        chunkSizeWarningLimit: 20000,
    },

    test: {
        root: ".",
        include: ["tests/**/*.test.js"],
    },
}));
