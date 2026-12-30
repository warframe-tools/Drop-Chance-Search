import { describe, it, expect, vi, afterEach } from "vitest";
import { findPageRedirect, lookupWikiPages } from "../scripts/update-drops.mjs";

describe("findPageRedirect", () => {
    const base = "https://www.warframe.com/droptables";

    it("reads a meta refresh redirect", () => {
        const html = '<meta http-equiv="refresh" content="0; url=https://cdn.example.com/drops.html">';
        expect(findPageRedirect(html, base)).toBe("https://cdn.example.com/drops.html");
    });

    it("reads a JavaScript redirect", () => {
        const html = '<script>window.location.href = "https://cdn.example.com/drops.html";</script>';
        expect(findPageRedirect(html, base)).toBe("https://cdn.example.com/drops.html");
    });

    it("resolves relative redirects", () => {
        const html = '<script>location.replace("/new/drops.html")</script>';
        expect(findPageRedirect(html, base)).toBe("https://www.warframe.com/new/drops.html");
    });

    it("returns null when there is no redirect", () => {
        expect(findPageRedirect("<html><body>Nothing here</body></html>", base)).toBe(null);
    });
});

describe("lookupWikiPages", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    function stubWiki(responseByCall) {
        let call = 0;
        vi.stubGlobal("fetch", vi.fn(async () => {
            const response = responseByCall[Math.min(call, responseByCall.length - 1)];
            call++;
            return { ok: true, json: async () => response };
        }));
    }

    it("records canonical titles and skips missing pages", async () => {
        stubWiki([{
            batchcomplete: "",
            query: {
                normalized: [{ from: "forma blueprint", to: "Forma Blueprint" }],
                redirects: [{ from: "Forma Blueprint", to: "Forma" }],
                pages: [
                    { pageid: 1, ns: 0, title: "Forma" },
                    { pageid: -1, ns: 0, title: "Seer Barrel", missing: "" },
                ],
            },
        }]);
        const pages = await lookupWikiPages(["forma blueprint", "Seer Barrel"]);
        expect(pages).toEqual({ "forma blueprint": "Forma" });
    });

    it("matches titles that differ only in letter case", async () => {
        stubWiki([{
            batchcomplete: "",
            query: {
                pages: [
                    { pageid: -1, ns: 0, title: "Foo Bar", missing: "" },
                    { pageid: 5, ns: 0, title: "Foo BAR" },
                ],
            },
        }]);
        const pages = await lookupWikiPages(["Foo Bar"]);
        expect(pages).toEqual({ "Foo Bar": "Foo BAR" });
    });

    it("throws after three failed batches so the caller can keep the old map", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
        await expect(lookupWikiPages(["Anything"])).rejects.toThrow("offline");
    });
});
