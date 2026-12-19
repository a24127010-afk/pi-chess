import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifestPath = resolve(root, "public/manifest.webmanifest");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
  id: string;
  start_url: string;
  scope: string;
  display: string;
  orientation: string;
  icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
};

describe("cross-device install experience", () => {
  it("declares a standalone app with a root scope and any orientation", () => {
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.orientation).toBe("any");
  });

  it("ships at least one valid local app icon", () => {
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith("/")).toBe(true);
      expect(existsSync(resolve(root, "public", icon.src.slice(1)))).toBe(true);
      expect(icon.type).toBe("image/svg+xml");
    }
  });

  it("links the manifest and app icon from the document head", () => {
    const html = readFileSync(resolve(root, "index.html"), "utf8");
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('href="/chess-icon.svg"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
  });

  it("pre-caches the install shell without caching API responses", () => {
    const worker = readFileSync(resolve(root, "public/sw.js"), "utf8");
    expect(worker).toContain('"/manifest.webmanifest"');
    expect(worker).toContain('"/chess-icon.svg"');
    expect(worker).toContain('url.origin !== self.location.origin');
    expect(worker).toContain('request.method !== "GET"');
  });
});
