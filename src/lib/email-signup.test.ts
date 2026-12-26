import { afterEach, describe, expect, it, vi } from "vitest";

import { getSignupLocale } from "./email-signup";

afterEach(() => vi.unstubAllGlobals());

describe("signup locale", () => {
  // The backend rejects locales over 35 characters or in another format, which
  // would also block a withdrawal.
  const longest = "en-aaaaaaaa-aaaaaaaa-aaaaaaaa-aaaaa";

  it.each([
    [" en-US ", "en-US"],
    [longest, longest],
    [`${longest}a`, undefined],
    ["en_US", undefined],
  ])("reads %j as %j", (language, expected) => {
    vi.stubGlobal("navigator", { language });
    expect(getSignupLocale()).toBe(expected);
  });
});
