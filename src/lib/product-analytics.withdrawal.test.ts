import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ANALYTICS_CONSENT_KEY, writeAnalyticsConsent } from "./analytics";

const sdk = vi.hoisted(() => ({
  init: vi.fn(),
  register: vi.fn(),
  capture: vi.fn(),
  has_opted_out_capturing: vi.fn(() => true),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
  startSessionRecording: vi.fn(),
  stopSessionRecording: vi.fn(),
  reset: vi.fn(),
}));
vi.mock("posthog-js", () => ({ default: sdk }));

const pageLeave = { event: "$pageleave", properties: {} };

// Runs an event through the filter that the SDK received at initialization.
function filterEvent(event: unknown) {
  const [, options] = sdk.init.mock.calls[0] as unknown as [
    string,
    { before_send: (event: unknown) => unknown },
  ];
  return options.before_send(event);
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "test-project-token");
  vi.stubGlobal("window", {
    localStorage: { removeItem: vi.fn() },
    sessionStorage: { removeItem: vi.fn() },
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("analytics withdrawal", () => {
  it.each(["localStorage", "sessionStorage"] as const)(
    "still stops capture and replay when the %s getter throws",
    async (storage) => {
      const analytics = await import("./analytics-gate");
      expect(await analytics.enableProductAnalytics()).toBe(true);
      Object.defineProperty(window, storage, {
        get: () => {
          throw new Error("Storage unavailable");
        },
      });

      expect(() => analytics.disableProductAnalytics()).not.toThrow();
      expect(sdk.opt_out_capturing).toHaveBeenCalledOnce();
      expect(sdk.stopSessionRecording).toHaveBeenCalledOnce();
      expect(sdk.reset).toHaveBeenCalledWith(true);
      analytics.captureProductEvent("analytics consent accepted");
      expect(sdk.capture).not.toHaveBeenCalled();
    },
  );

  it.each(["opt_out_capturing", "stopSessionRecording", "reset"] as const)(
    "attempts every shutdown step even if %s throws",
    async (method) => {
      const analytics = await import("./analytics-gate");
      await analytics.enableProductAnalytics();
      sdk[method].mockImplementationOnce(() => {
        throw new Error("SDK unavailable");
      });
      window.localStorage.removeItem = () => {
        throw new Error("Storage unavailable");
      };
      const sessionRemoveItem = vi.fn();
      window.sessionStorage.removeItem = sessionRemoveItem;

      expect(() => analytics.disableProductAnalytics()).not.toThrow();
      expect(sdk.opt_out_capturing).toHaveBeenCalledOnce();
      expect(sdk.stopSessionRecording).toHaveBeenCalledOnce();
      expect(sdk.reset).toHaveBeenCalledWith(true);
      expect(sessionRemoveItem).toHaveBeenCalled();
    },
  );

  it("resets the device identity before allowing same-page reacceptance", async () => {
    const analytics = await import("./analytics-gate");
    await analytics.enableProductAnalytics();
    analytics.disableProductAnalytics();
    expect(sdk.reset).toHaveBeenCalledWith(true);
    expect(sdk.opt_out_capturing.mock.invocationCallOrder[0]).toBeLessThan(
      sdk.reset.mock.invocationCallOrder[0]!,
    );
    expect(await analytics.enableProductAnalytics()).toBe(true);
    expect(sdk.reset.mock.invocationCallOrder[0]).toBeLessThan(
      sdk.opt_in_capturing.mock.invocationCallOrder[1]!,
    );
    expect(sdk.init).toHaveBeenCalledOnce();
  });

  it("starts the SDK once per grant, however many pages ask for it", async () => {
    const analytics = await import("./analytics-gate");
    await Promise.all([
      analytics.enableProductAnalytics(),
      analytics.enableProductAnalytics(),
    ]);
    expect(await analytics.enableProductAnalytics()).toBe(true);
    expect(sdk.register).toHaveBeenCalledOnce();
    expect(sdk.startSessionRecording).toHaveBeenCalledOnce();

    analytics.disableProductAnalytics();
    expect(await analytics.enableProductAnalytics()).toBe(true);
    expect(sdk.startSessionRecording).toHaveBeenCalledTimes(2);
  });

  it("drops automatic events from withdrawal until the next grant, even if the SDK cannot opt out", async () => {
    const analytics = await import("./analytics-gate");
    await analytics.enableProductAnalytics();
    expect(filterEvent(pageLeave)).not.toBeNull();

    const duringShutdown: unknown[] = [];
    sdk.opt_out_capturing.mockImplementationOnce(() => {
      // The real SDK captures buffered replay data before it opts out.
      duringShutdown.push(filterEvent(pageLeave));
      throw new Error("Storage unavailable");
    });
    analytics.disableProductAnalytics();
    expect(duringShutdown).toEqual([null]);
    expect(filterEvent(pageLeave)).toBeNull();

    await analytics.enableProductAnalytics();
    expect(filterEvent(pageLeave)).not.toBeNull();
  });

  it("drops automatic events after a partial start until a retry succeeds", async () => {
    const analytics = await import("./analytics-gate");
    sdk.register.mockImplementationOnce(() => {
      throw new Error("SDK unavailable");
    });

    expect(await analytics.enableProductAnalytics()).toBe(false);
    expect(filterEvent(pageLeave)).toBeNull();

    expect(await analytics.enableProductAnalytics()).toBe(true);
    expect(sdk.init).toHaveBeenCalledOnce();
    expect(filterEvent(pageLeave)).not.toBeNull();
  });

  it("lets no pending or stale page view restart analytics after another tab withdraws consent", async () => {
    const listeners = new Map<string, (event: { key: string }) => void>();
    const values = new Map<string, string>();
    const localStorage = {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value),
    };
    vi.stubGlobal("window", {
      addEventListener: (
        type: string,
        listener: (event: { key: string }) => void,
      ) => listeners.set(type, listener),
      localStorage,
      sessionStorage: { removeItem: vi.fn() },
    });
    const analytics = await import("./analytics-gate");
    const onChange = vi.fn();
    const chooseInOtherTab = (choice: "accepted" | "declined") => {
      writeAnalyticsConsent(localStorage, choice);
      listeners.get("storage")?.({ key: ANALYTICS_CONSENT_KEY });
    };

    writeAnalyticsConsent(localStorage, "accepted");
    analytics.watchAnalyticsConsent(onChange);
    const pending = analytics.resumeProductAnalytics();
    chooseInOtherTab("declined");
    // An effect from before the withdrawal can still run after it.
    const stale = analytics.resumeProductAnalytics();
    expect(await Promise.all([pending, stale])).toEqual([false, false]);
    expect(sdk.init).not.toHaveBeenCalled();

    chooseInOtherTab("accepted");
    expect(await analytics.resumeProductAnalytics()).toBe(true);

    // The same applies once the SDK is running.
    chooseInOtherTab("declined");
    expect(await analytics.resumeProductAnalytics()).toBe(false);
    expect(filterEvent(pageLeave)).toBeNull();
    expect(onChange.mock.calls).toEqual([
      ["accepted"],
      ["declined"],
      ["accepted"],
      ["declined"],
    ]);
  });
});
