import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type TestInitOptions = {
  before_send: (event: unknown) => unknown;
};

const sdk = {
  capture: vi.fn(),
  has_opted_out_capturing: () => false,
  init: vi.fn<(token: string, options: TestInitOptions) => void>(),
  opt_out_capturing: vi.fn(),
  register: vi.fn(),
  reset: vi.fn(),
  startSessionRecording: vi.fn(),
  stopSessionRecording: vi.fn(),
};
const loadSdk = vi.fn(() => ({ default: sdk }));

describe("product analytics", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.doMock("posthog-js", loadSdk);
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "test-project-token");
    vi.stubGlobal("window", {
      location: { origin: "https://a3.lol" },
    });
  });

  afterEach(() => {
    vi.doUnmock("posthog-js");
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("clears persisted PostHog identity without loading the SDK", async () => {
    const { disableProductAnalytics } = await import("./analytics-gate");
    const localRemoveItem = vi.fn();
    const sessionRemoveItem = vi.fn();

    vi.stubGlobal("window", {
      localStorage: { removeItem: localRemoveItem },
      location: { origin: "https://a3.lol" },
      sessionStorage: { removeItem: sessionRemoveItem },
    });

    disableProductAnalytics();

    expect(loadSdk).not.toHaveBeenCalled();
    expect(localRemoveItem).toHaveBeenCalledWith(
      "ph_test-project-token_posthog",
    );
    expect(sessionRemoveItem).toHaveBeenCalledWith(
      "ph_test-project-token_posthog",
    );
  });

  it("captures bounded CTA and navigation events after consent", async () => {
    const {
      captureNavigationClick,
      captureProductEvent,
      disableProductAnalytics,
      enableProductAnalytics,
    } = await import("./analytics-gate");
    // The SDK must stay unloaded until a visitor opts in.
    expect(loadSdk).not.toHaveBeenCalled();

    expect(await enableProductAnalytics()).toBe(true);
    expect(loadSdk).toHaveBeenCalledOnce();
    const [token, initOptions] = sdk.init.mock.calls[0]!;
    expect(token).toBe("test-project-token");
    expect(initOptions).toMatchObject({
      advanced_disable_feature_flags: true,
      autocapture: {
        capture_copied_text: false,
        dom_event_allowlist: ["click"],
        element_allowlist: ["a", "button"],
      },
      capture_dead_clicks: { capture_dead_swipes: true },
      capture_exceptions: { capture_console_errors: false },
      capture_heatmaps: true,
      capture_pageleave: true,
      capture_performance: { network_timing: false, web_vitals: true },
      disable_capture_url_hashes: true,
      disable_session_recording: false,
      mask_all_element_attributes: true,
      mask_all_text: true,
      rageclick: { ignore_text_selection: true },
      session_recording: {
        maskAllInputs: true,
        recordBody: false,
        recordHeaders: false,
      },
    });
    expect(sdk.register).toHaveBeenCalledWith({
      app_name: "a3dotlol",
      surface: "web",
    });
    expect(sdk.startSessionRecording).toHaveBeenCalledOnce();

    const sanitized = initOptions.before_send({
      $set: { $initial_current_url: "https://a3.lol/?email=private" },
      event: "$pageview",
      properties: {
        $browser: "Chrome",
        $current_url: "https://a3.lol/about?email=private#secret",
        $device_id: "anonymous-device",
        $raw_user_agent: "private user agent",
        $referrer: "https://search.example/?q=private#secret",
        $session_entry_url: "https://a3.lol/?email=private#secret",
        $session_id: "anonymous-session",
        app_name: "a3dotlol",
        distinct_id: "anonymous-device",
        path: "/about",
        surface: "web",
        token: "test-project-token",
        utm_campaign: "private-query-value",
      },
      uuid: "01a28b4e-22c5-4f43-9814-444c017a87b9",
    });

    expect(sanitized).toEqual({
      event: "$pageview",
      properties: {
        $browser: "Chrome",
        $current_url: "/about",
        $device_id: "anonymous-device",
        $referrer: "https://search.example",
        $session_entry_url: "/",
        $session_id: "anonymous-session",
        app_name: "a3dotlol",
        distinct_id: "anonymous-device",
        path: "/about",
        surface: "web",
        token: "test-project-token",
      },
      timestamp: undefined,
      uuid: "01a28b4e-22c5-4f43-9814-444c017a87b9",
    });
    expect(sanitized).not.toHaveProperty("$set");

    captureNavigationClick(
      createAnchor("https://www.youtube.com/@alecschneider", {
        analyticsCta: "youtube_live",
        analyticsPlacement: "hero",
      }),
    );

    expect(sdk.capture).toHaveBeenNthCalledWith(
      1,
      "primary call to action clicked",
      {
        app_name: "a3dotlol",
        cta_key: "youtube_live",
        placement: "hero",
        surface: "web",
      },
    );
    expect(sdk.capture).toHaveBeenNthCalledWith(2, "navigation link clicked", {
      app_name: "a3dotlol",
      destination_host: "www.youtube.com",
      destination_type: "external",
      placement: "hero",
      surface: "web",
    });

    captureProductEvent("analytics consent accepted", {
      unexpected: "never send this",
    } as never);
    expect(sdk.capture).toHaveBeenLastCalledWith("analytics consent accepted", {
      app_name: "a3dotlol",
      surface: "web",
    });

    disableProductAnalytics();
    expect(sdk.stopSessionRecording).toHaveBeenCalledOnce();
    captureProductEvent("analytics consent accepted");
    expect(sdk.capture).toHaveBeenCalledTimes(3);

    // Re-enabling must neither reload the SDK nor re-initialize it.
    expect(await enableProductAnalytics()).toBe(true);
    expect(loadSdk).toHaveBeenCalledOnce();
    expect(sdk.init).toHaveBeenCalledOnce();
  });

  it("keeps automatic diagnostics useful while removing content and URL data", async () => {
    vi.stubGlobal("document", {
      scripts: [{ src: "https://a3.lol/_next/app.js?token=private" }],
    });
    const { enableProductAnalytics } = await import("./analytics-gate");
    expect(await enableProductAnalytics()).toBe(true);

    const beforeSend = sdk.init.mock.calls[0]![1].before_send;

    expect(
      beforeSend({
        event: "$autocapture",
        properties: {
          $current_url: "https://a3.lol/contact?email=private#secret",
          $elements: [
            {
              $el_text: "Private form content",
              attr__href: "/about?token=secret#private",
              attr__id: "private-id",
              nth_child: 2,
              nth_of_type: 1,
              tag_name: "a",
            },
          ],
          $elements_chain: "a:nth-child(2):nth-of-type(1)",
          $event_type: "click",
          $external_click_url: "https://example.com/path?token=secret#private",
          $session_id: "anonymous-session",
          $window_id: "anonymous-window",
          app_name: "wrong-app",
          distinct_id: "anonymous-device",
          email: "private@example.com",
          surface: "wrong-surface",
        },
      }),
    ).toEqual(
      expect.objectContaining({
        event: "$autocapture",
        properties: {
          $current_url: "/contact",
          $elements: [
            {
              attr__href: "/about",
              nth_child: 2,
              nth_of_type: 1,
              tag_name: "a",
            },
          ],
          $elements_chain: "a:nth-child(2):nth-of-type(1)",
          $event_type: "click",
          $external_click_url: "https://example.com",
          $session_id: "anonymous-session",
          $window_id: "anonymous-window",
          app_name: "a3dotlol",
          distinct_id: "anonymous-device",
          surface: "web",
        },
      }),
    );

    const heatmapResult = beforeSend({
      event: "$$heatmap",
      properties: {
        $heatmap_data: {
          "https://a3.lol/about?email=private#secret": [
            { target_fixed: false, type: "click", x: 42, y: 84 },
          ],
        },
        distinct_id: "anonymous-device",
      },
    }) as { event?: unknown; properties?: unknown } | null;
    expect(heatmapResult?.event).toBe("$$heatmap");
    expect(heatmapResult?.properties).toEqual({
      $heatmap_data: {
        "/about": [{ target_fixed: false, type: "click", x: 42, y: 84 }],
      },
      app_name: "a3dotlol",
      distinct_id: "anonymous-device",
      surface: "web",
    });

    const exceptionResult = beforeSend({
      event: "$exception",
      properties: {
        $exception_list: [
          {
            stacktrace: {
              frames: [
                {
                  abs_path: "https://a3.lol/_next/app.js?token=private",
                  colno: 9,
                  context_line: "const email = 'private@example.com'",
                  filename: "https://a3.lol/_next/app.js?token=private",
                  function: "submitContact",
                  in_app: true,
                  lineno: 12,
                  platform: "web:javascript",
                },
              ],
              type: "raw",
            },
            type: "TypeError",
            value: "Request failed for private@example.com",
          },
        ],
        $exception_level: "error",
        distinct_id: "anonymous-device",
      },
    }) as { event?: unknown; properties?: unknown } | null;
    expect(exceptionResult?.event).toBe("$exception");
    expect(exceptionResult?.properties).toEqual({
      $exception_level: "error",
      $exception_list: [
        {
          stacktrace: {
            frames: [
              {
                colno: 9,
                filename: "/_next/app.js",
                function: "submitContact",
                in_app: true,
                lineno: 12,
                platform: "web:javascript",
              },
            ],
            type: "raw",
          },
          type: "TypeError",
        },
      ],
      app_name: "a3dotlol",
      distinct_id: "anonymous-device",
      surface: "web",
    });
  });
});

function createAnchor(
  href: string,
  dataset: Record<string, string>,
): HTMLAnchorElement {
  return {
    closest: () => null,
    dataset,
    getAttribute: (name: string) => (name === "href" ? href : null),
  } as unknown as HTMLAnchorElement;
}
