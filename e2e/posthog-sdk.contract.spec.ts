import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import type { PostHog } from "posthog-js";

// Exercise the browser entry that bundlers ship, not the package's unbundled
// lib files. Only the public API is used, and all external transport is fake.
const sdkRoot = new URL("../node_modules/posthog-js/", import.meta.url);
const manifest = JSON.parse(
  readFileSync(new URL("package.json", sdkRoot), "utf8"),
) as { module: string };
const sdkSource = readFileSync(new URL(manifest.module, sdkRoot), "utf8");

const contractPath = "/__posthog-contract";
const sdkPath = "/__posthog-sdk.mjs";
const storageKey = "ph_phc_local_e2e_not_a_real_token_posthog";

type SdkWindow = Window & { contractSdk: PostHog };

async function interceptTransport(page: Page, baseURL: string | undefined) {
  const flagRequests: string[] = [];
  await page.context().route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === baseURL) {
      if (url.pathname === contractPath) {
        return route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><title>SDK contract</title><body><script type="module">import { PostHog } from "${sdkPath}"; window.contractSdk = new PostHog();</script></body>`,
        });
      }
      if (url.pathname === sdkPath) {
        return route.fulfill({
          contentType: "text/javascript",
          body: sdkSource,
        });
      }
      return route.continue();
    }
    if (url.hostname.endsWith(".posthog.com")) {
      if (request.method() === "POST" && url.pathname.startsWith("/flags")) {
        flagRequests.push(request.postData() ?? "");
      }
      return route.fulfill({
        status: 200,
        headers: {
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "*",
          "access-control-allow-origin": "*",
        },
        contentType: "application/json",
        body: "{}",
      });
    }
    return route.abort();
  });
  return flagRequests;
}

for (const flagsDisabled of [false, true]) {
  test(`shipped SDK rotates identity on withdrawal; flags disabled=${flagsDisabled} controls later requests`, async ({
    page,
    baseURL,
  }) => {
    const flagRequests = await interceptTransport(page, baseURL);
    await page.goto(contractPath);
    await page.waitForFunction(() => "contractSdk" in window);

    const readIdentity = () =>
      page.evaluate(() => {
        const sdk = (window as unknown as SdkWindow).contractSdk;
        return {
          deviceId: sdk.get_property("$device_id") as unknown,
          distinctId: sdk.get_distinct_id(),
        };
      });

    await page.evaluate((disabled) => {
      const sdk = (window as unknown as SdkWindow).contractSdk;
      sdk.init("phc_contract_not_a_real_token", {
        advanced_disable_feature_flags: disabled,
        api_host: "https://eu.i.posthog.com",
        autocapture: false,
        capture_pageleave: false,
        capture_pageview: false,
        defaults: "2026-06-25",
        disable_compression: true,
        disable_session_recording: true,
        disable_surveys: true,
        opt_out_capturing_by_default: true,
        opt_out_persistence_by_default: true,
        persistence: "localStorage",
        remote_config_refresh_interval_ms: 0,
      });
      sdk.opt_in_capturing({ captureEventName: false });
    }, flagsDisabled);

    const before = await readIdentity();
    expect(before.distinctId).toBeTruthy();
    expect(before.deviceId).toBeTruthy();

    // Same order as disableProductAnalytics.
    const withdrawn = await page.evaluate(() => {
      const sdk = (window as unknown as SdkWindow).contractSdk;
      sdk.opt_out_capturing();
      sdk.stopSessionRecording();
      sdk.reset(true);
      return {
        captureDropped: sdk.capture("after withdrawal") === undefined,
        optedOut: sdk.has_opted_out_capturing(),
      };
    });
    expect(withdrawn).toEqual({ captureDropped: true, optedOut: true });

    const after = await readIdentity();
    expect(after.distinctId).toBeTruthy();
    expect(after.distinctId).not.toBe(before.distinctId);
    expect(after.deviceId).not.toBe(before.deviceId);

    if (flagsDisabled) {
      // Outlast the SDK's five-millisecond flag reload debounce.
      await page.waitForTimeout(250);
      expect(flagRequests).toEqual([]);
    } else {
      // Control: without the option, reset sends the new identity after opt-out.
      await expect
        .poll(() =>
          flagRequests.some((body) => body.includes(after.distinctId)),
        )
        .toBe(true);
    }
  });
}

test("built site clears identity on withdrawal and never requests flags", async ({
  page,
  baseURL,
}) => {
  const flagRequests = await interceptTransport(page, baseURL);
  const readStoredIdentity = () =>
    page.evaluate((key) => {
      const stored = JSON.parse(localStorage.getItem(key) ?? "null") as {
        $device_id?: unknown;
        distinct_id?: unknown;
      } | null;
      return stored?.distinct_id
        ? { deviceId: stored.$device_id, distinctId: stored.distinct_id }
        : null;
    }, storageKey);
  // Withdrawal must remove the whole record, not only the distinct ID.
  const readStoredRecord = () =>
    page.evaluate((key) => localStorage.getItem(key), storageKey);

  await page.goto("/cookies");
  await page.getByRole("button", { name: "Accept analytics" }).click();
  await expect.poll(readStoredIdentity).not.toBeNull();
  const first = await readStoredIdentity();

  await page
    .getByRole("button", { name: "Decline analytics", exact: true })
    .click();
  await expect.poll(readStoredRecord).toBeNull();
  // Outlast the SDK's 250 ms storage debounce: withdrawn state must stay gone.
  await page.waitForTimeout(400);
  expect(await readStoredRecord()).toBeNull();

  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect.poll(readStoredIdentity).not.toBeNull();
  const second = await readStoredIdentity();
  expect(second?.distinctId).not.toBe(first?.distinctId);
  expect(second?.deviceId).not.toBe(first?.deviceId);
  expect(flagRequests).toEqual([]);
});
