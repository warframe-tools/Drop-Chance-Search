import { describe, it, expect } from "vitest";
import { findPageRedirect } from "../scripts/update-drops.mjs";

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
