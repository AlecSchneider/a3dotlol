// @vitest-environment node
// Next 16.3.5 still exports the legacy helper name despite its Proxy docs.
import { unstable_doesMiddlewareMatch as unstable_doesProxyMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config } from "../proxy";
import { shortcutDestination } from "./shortcut-redirects";

// e2e/redirects.spec.ts checks every shortcut's destination, status and headers
// against the real server.
describe("shortcut redirects", () => {
  it("preserves duplicate queries without overriding fixed destination values", () => {
    const url = shortcutDestination(
      new URL("https://a3.lol/youtube?tag=a&tag=b&sub_confirmation=0"),
    );
    expect(url?.searchParams.getAll("tag")).toEqual(["a", "b"]);
    expect(url?.searchParams.get("sub_confirmation")).toBe("1");
  });

  it("matches the previous case-insensitive redirect behavior", () => {
    expect(
      unstable_doesProxyMatch({ config, nextConfig: {}, url: "/EMAIL" }),
    ).toBe(true);
    expect(shortcutDestination(new URL("https://a3.lol/EMAIL"))?.pathname).toBe(
      "/contact",
    );
  });

  it.each([
    "/",
    "/contact",
    "/github/nested",
    "/_next/static/app.js",
    "/robots.txt",
    "/constructor",
    "/unknown",
  ])("leaves %s alone", (path) => {
    expect(unstable_doesProxyMatch({ config, nextConfig: {}, url: path })).toBe(
      false,
    );
    expect(shortcutDestination(new URL(`https://a3.lol${path}`))).toBeNull();
  });
});
