import { describe, expect, it, vi } from "vitest";

import {
  ANALYTICS_CONSENT_KEY,
  ANALYTICS_CONSENT_VERSION,
  readAnalyticsConsent,
  readAnalyticsConsentEvent,
  subscribeToAnalyticsConsentStorage,
  writeAnalyticsConsent,
} from "./analytics";

const DAY_MS = 24 * 60 * 60 * 1_000;
const now = 200 * DAY_MS;
const record = (overrides: object = {}) =>
  JSON.stringify({
    choice: "accepted",
    decidedAt: now,
    version: ANALYTICS_CONSENT_VERSION,
    ...overrides,
  });

describe("analytics consent storage synchronization", () => {
  it.each([
    [
      "a grant for a narrower scope",
      // Fixed on purpose: lowering the current version must not revive it.
      record({ version: 2 }),
    ],
    [
      "a choice older than 180 days",
      record({ decidedAt: now - 180 * DAY_MS - 1 }),
    ],
    ["a choice dated in the future", record({ decidedAt: now + 1 })],
    ["malformed data", "{"],
  ])("discards %s and asks again", (_label, stored) => {
    const removeItem = vi.fn();

    expect(
      readAnalyticsConsent({ getItem: () => stored, removeItem }, now),
    ).toBeNull();
    expect(removeItem).toHaveBeenCalledWith(ANALYTICS_CONSENT_KEY);
  });

  it("keeps a choice for 180 days", () => {
    const stored = record({ decidedAt: now - 180 * DAY_MS });

    expect(
      readAnalyticsConsent({ getItem: () => stored, removeItem: vi.fn() }, now),
    ).toBe("accepted");
  });

  it("deletes an older grant when a withdrawal cannot be saved", () => {
    const values = new Map([[ANALYTICS_CONSENT_KEY, record()]]);
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: () => {
        throw new Error("Storage is full");
      },
    };

    expect(readAnalyticsConsent(storage, now)).toBe("accepted");
    writeAnalyticsConsent(storage, "declined", now);
    expect(readAnalyticsConsent(storage, now)).toBeNull();
  });

  it("applies consent changes made in another tab", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value),
    };
    let storageListener = (_event: Pick<StorageEvent, "key">) => {
      throw new Error("Storage listener was not registered");
    };
    const target = {
      localStorage: storage,
      addEventListener: vi.fn(
        (_type: "storage", listener: typeof storageListener) => {
          storageListener = listener;
        },
      ),
      removeEventListener: vi.fn(),
    };
    const choices = vi.fn();

    writeAnalyticsConsent(storage, "accepted", 1_000);
    const unsubscribe = subscribeToAnalyticsConsentStorage(
      target,
      choices,
      () => 1_000,
    );

    expect(choices).toHaveBeenLastCalledWith("accepted");

    writeAnalyticsConsent(storage, "declined", 1_000);
    storageListener({ key: ANALYTICS_CONSENT_KEY });

    expect(choices).toHaveBeenLastCalledWith("declined");
    expect(choices).toHaveBeenCalledTimes(2);

    storageListener({ key: "unrelated" });
    expect(choices).toHaveBeenCalledTimes(2);

    unsubscribe();
    expect(target.removeEventListener).toHaveBeenCalledWith(
      "storage",
      expect.any(Function),
    );
  });

  it("accepts only the two consent choices from same-window events", () => {
    expect(readAnalyticsConsentEvent({ detail: "accepted" })).toBe("accepted");
    expect(readAnalyticsConsentEvent({ detail: "declined" })).toBe("declined");
    for (const detail of [
      "ACCEPTED",
      "",
      null,
      undefined,
      { choice: "accepted" },
    ]) {
      expect(readAnalyticsConsentEvent({ detail })).toBeNull();
    }
    expect(
      readAnalyticsConsentEvent(new Event("analytics-consent-changed")),
    ).toBeNull();
  });
});
