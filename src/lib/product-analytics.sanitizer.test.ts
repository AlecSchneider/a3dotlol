import { afterEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  init: vi.fn(),
  has_opted_out_capturing: () => false,
  register: vi.fn(),
  startSessionRecording: vi.fn(),
}));
vi.mock("posthog-js", () => ({ default: sdk }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function sanitizer() {
  // Keep the module's initialization state isolated as well as mock-call history.
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "test-project-token");
  vi.stubGlobal("window", { location: { origin: "https://a3.lol" } });
  const { enableProductAnalytics } = await import("./product-analytics");
  await enableProductAnalytics();
  return (
    sdk.init.mock.calls[0] as unknown as [
      string,
      { before_send: (event: unknown) => unknown },
    ]
  )[1].before_send;
}

describe("analytics ingestion sanitization", () => {
  it("reports unknown page paths as /404 in events and replay", async () => {
    const clean = await sanitizer();
    const marker = "synthetic-private-marker";
    const url = `https://a3.lol/${marker}`;
    const result = clean({
      event: "$pageleave",
      properties: {
        $current_url: url,
        $pathname: `/${marker}`,
        $prev_pageview_pathname: `/${marker}`,
        $referrer: url,
        $session_entry_url: url,
      },
    });
    expect(result).toMatchObject({
      properties: {
        $current_url: "/404",
        $pathname: "/404",
        $prev_pageview_pathname: "/404",
        $referrer: "/404",
        $session_entry_url: "/404",
      },
    });
    expect(
      clean({ event: "$pageview", properties: { $referrer: "$direct" } }),
    ).toMatchObject({ properties: { $referrer: "$direct" } });

    vi.stubGlobal("document", {
      scripts: [{ src: "https://a3.lol/_next/app.js" }],
    });
    const automatic = [
      clean({
        event: "$autocapture",
        properties: { $elements: [{ tag_name: "a", attr__href: url }] },
      }),
      clean({
        event: "$exception",
        properties: {
          $exception_list: [
            {
              type: "Error",
              stacktrace: {
                frames: [
                  { filename: url },
                  { filename: `https://a3.lol/_next/${marker}.js` },
                ],
              },
            },
          ],
        },
      }),
    ];
    expect(JSON.stringify(automatic)).not.toContain(marker);
    expect(JSON.stringify(automatic).match(/\/404/g)).toHaveLength(3);

    const [, options] = sdk.init.mock.calls[0] as unknown as [
      string,
      {
        session_recording: {
          maskCapturedNetworkRequestFn: (request: { name: string }) => unknown;
        };
      },
    ];
    const { maskCapturedNetworkRequestFn: mask } = options.session_recording;
    expect(mask({ name: `${url}?email=private` })).toEqual({
      name: "https://a3.lol/404",
    });
    expect(mask({ name: "https://a3.lol/about#private" })).toEqual({
      name: "https://a3.lol/about",
    });
  });

  it("sends heatmaps only for known pages without a form", async () => {
    const clean = await sanitizer();
    const points = [{ target_fixed: false, type: "click", x: 50, y: 600 }];
    const heatmap = (paths: string[]) => ({
      event: "$$heatmap",
      properties: {
        $heatmap_data: Object.fromEntries(
          paths.map((path) => [`https://a3.lol${path}`, points]),
        ),
      },
    });
    const excluded = ["/", "/contact", "/support", "/unknown"];

    expect(clean(heatmap([...excluded, "/about"]))).toHaveProperty(
      "properties.$heatmap_data",
      { "/about": points },
    );
    expect(clean(heatmap(excluded))).toBeNull();
  });

  it.each(["email_signup_submitted", "email_signup_succeeded"])(
    "never uploads the selected email purposes with %s",
    async (event) => {
      const clean = await sanitizer();
      expect(
        clean({
          event,
          properties: {
            product_key: "a3dotlol",
            product_updates: true,
            publisher_promotions: false,
          },
        }),
      ).toMatchObject({
        event,
        properties: expect.toSatisfy(
          (properties: Record<string, unknown>) =>
            Object.keys(properties).sort().join() ===
            "app_name,product_key,surface",
        ) as unknown,
      });
    },
  );

  it.each([false, true])(
    "preserves sanitized elements and chain regardless of key order (%s)",
    async (chainFirst) => {
      const clean = await sanitizer();
      const elements = [
        {
          tag_name: "a",
          nth_child: 2,
          attr__href: "/about?private=value#secret",
          text: "private text",
        },
      ];
      const properties = chainFirst
        ? { $elements_chain: "untrusted text", $elements: elements }
        : { $elements: elements, $elements_chain: "untrusted text" };
      expect(clean({ event: "$autocapture", properties })).toMatchObject({
        properties: {
          $elements: [{ tag_name: "a", nth_child: 2, attr__href: "/about" }],
          $elements_chain: "a:nth-child(2)",
          app_name: "a3dotlol",
          surface: "web",
        },
      });
      expect(
        JSON.stringify(clean({ event: "$autocapture", properties })),
      ).not.toMatch(/private|secret|untrusted/);
    },
  );

  it("drops an untrusted chain without valid elements and unknown event names", async () => {
    const clean = await sanitizer();
    for (const elements of [undefined, null, [], [{ tag_name: "<script>" }]]) {
      expect(
        clean({
          event: "$autocapture",
          properties: { $elements: elements, $elements_chain: "private" },
        }),
      ).toMatchObject({
        properties: { app_name: "a3dotlol", surface: "web" },
      });
      expect(
        JSON.stringify(
          clean({
            event: "$autocapture",
            properties: { $elements: elements, $elements_chain: "private" },
          }),
        ),
      ).not.toContain("$elements");
    }
    for (const event of ["unlisted", "constructor", "toString", "__proto__"]) {
      expect(clean({ event, properties: {} })).toBeNull();
    }
  });

  it("measures allowlist allocations and URL parsing for a bounded click ancestry", async () => {
    const clean = await sanitizer();
    const urls = vi.fn();
    const sets = vi.fn();
    vi.stubGlobal(
      "URL",
      new Proxy(URL, {
        construct(target, args) {
          urls();
          return Reflect.construct(target, args) as URL;
        },
      }),
    );
    vi.stubGlobal(
      "Set",
      new Proxy(Set, {
        construct(target, args) {
          sets();
          return Reflect.construct(target, args) as Set<unknown>;
        },
      }),
    );
    const result = clean({
      event: "$autocapture",
      properties: {
        $elements: Array.from({ length: 20 }, () => ({
          tag_name: "a",
          attr__href: "/about?private=value",
        })),
        $elements_chain: "untrusted",
      },
    });
    expect(JSON.stringify(result)).not.toMatch(/private|untrusted/);
    expect(sets).not.toHaveBeenCalled();
    expect(urls).toHaveBeenCalledTimes(20);
  });
});
