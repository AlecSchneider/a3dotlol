import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  expect,
  test,
  type BrowserContext,
  type Page,
  type Request,
} from "@playwright/test";

const storageKey = "ph_phc_local_e2e_not_a_real_token_posthog";
const recorderSource = readFileSync(
  new URL("../node_modules/posthog-js/dist/lazy-recorder.js", import.meta.url),
  "utf8",
);

// Replay compresses individual snapshots inside the compressed request.
function decode(value: unknown): unknown {
  if (typeof value === "string" && value.startsWith("\x1f\x8b")) {
    return decode(
      JSON.parse(gunzipSync(Buffer.from(value, "latin1")).toString("utf8")),
    );
  }
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, decode(entry)]),
    );
  }
  return value;
}

function readBody(request: Request) {
  const body = request.postDataBuffer();
  if (!body) return "";
  const compressed = body[0] === 0x1f && body[1] === 0x8b;
  const text = (compressed ? gunzipSync(body) : body).toString("utf8");
  try {
    return JSON.stringify(decode(JSON.parse(text)));
  } catch {
    return text;
  }
}

async function recordUploads(
  page: Page,
  context: BrowserContext,
  baseURL: string | undefined,
  { replay = false } = {},
) {
  const uploads: string[] = [];

  // The SDK drops every event from automated browsers. Look like an ordinary
  // one so its real upload path runs against the fake transport below.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", {
      get: () => false,
    });
    Object.defineProperty(Navigator.prototype, "userAgentData", {
      get: () => undefined,
    });
  });

  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === baseURL) return route.continue();
    if (!url.hostname.endsWith(".posthog.com")) return route.abort();
    if (request.method() === "POST") uploads.push(readBody(request));

    const isRecorder = url.pathname.endsWith("/lazy-recorder.js");
    const isConfig = /^\/array\/[^/]+\/config$/.test(url.pathname);
    return route.fulfill({
      status: 200,
      headers: {
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "*",
        "access-control-allow-origin": "*",
      },
      contentType: isRecorder ? "text/javascript" : "application/json",
      body: isRecorder
        ? recorderSource
        : replay && isConfig
          ? JSON.stringify({ sessionRecording: { endpoint: "/s/" } })
          : "{}",
    });
  });

  return () => uploads.join("\n");
}

const readStoredRecord = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), storageKey);

async function acceptAnalytics(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Accept analytics" }).click();
  await expect.poll(() => readStoredRecord(page)).not.toBeNull();
}

test("signup saves the selected purposes without sending them to analytics", async ({
  page,
  context,
  baseURL,
}) => {
  const uploads = await recordUploads(page, context, baseURL);
  const mutations: unknown[] = [];

  // Convex resolves a mutation once a transition reaches its commit timestamp.
  await context.routeWebSocket(/.*/, (socket) => {
    const initial = { identity: 0, querySet: 0, ts: "AAAAAAAAAAA=" };
    const committed = { ...initial, ts: "AQAAAAAAAAA=" };
    socket.onMessage((data) => {
      const message = JSON.parse(String(data)) as {
        args?: unknown[];
        requestId?: number;
        type: string;
      };
      if (message.type !== "Mutation") return;
      mutations.push(...(message.args ?? []));
      socket.send(
        JSON.stringify({
          type: "MutationResponse",
          requestId: message.requestId,
          success: true,
          result: null,
          ts: committed.ts,
          logLines: [],
        }),
      );
      socket.send(
        JSON.stringify({
          type: "Transition",
          startVersion: initial,
          endVersion: committed,
          modifications: [],
        }),
      );
    });
  });

  await acceptAnalytics(page);
  await page
    .getByLabel("Email address", { exact: true })
    .fill("browser-test@example.com");
  await page.getByRole("checkbox", { name: "a3.lol product updates" }).check();
  await page.getByRole("button", { name: "save email choices" }).click();
  await expect(page.getByText("Your choices were saved.")).toBeVisible();

  expect(mutations).toEqual([
    expect.objectContaining({
      email: "browser-test@example.com",
      productUpdates: true,
      publisherPromotions: false,
    }),
  ]);

  // Seeing both events proves the check below reads real, decoded uploads.
  for (const event of ["email_signup_submitted", "email_signup_succeeded"]) {
    await expect.poll(uploads, { timeout: 10_000 }).toContain(event);
  }
  expect(uploads()).not.toMatch(
    /product_?updates|publisher_?promotions|browser-test/i,
  );
});

test("unknown addresses never reach analytics or replay", async ({
  page,
  context,
  baseURL,
}) => {
  const marker = "synthetic-private-marker";
  const uploads = await recordUploads(page, context, baseURL, { replay: true });
  await context.routeWebSocket(/.*/, () => undefined);
  await acceptAnalytics(page);

  await page.goto(`/${marker}?email=${marker}#${marker}`);
  await expect.poll(uploads, { timeout: 10_000 }).toContain('"path":"/404"');
  // The recorder uploads nothing until the visitor interacts with the page, and
  // it may still be starting, so click until its first batch arrives.
  await expect
    .poll(
      async () => {
        await page.getByRole("heading", { level: 1 }).click();
        return uploads();
      },
      { timeout: 15_000 },
    )
    .toMatch(/"href":"https?:\/\/[^"/]+\/404"/);
  // A decompressed full snapshot of this page, not of the homepage before it,
  // so the marker check below also covers the recorded page content.
  await expect
    .poll(uploads, { timeout: 10_000 })
    .toMatch(/"node":\{.*This page made €0\..*"initialOffset"/);

  // Leaving a 404 is a full page load, and Playwright cannot reliably read what
  // the SDK sends during unload. Hold the first click on the page so its events
  // upload normally; every click listener still runs.
  const back = page.getByRole("link", { name: "Back to a3.lol" });
  await page.evaluate(() =>
    window.addEventListener("click", (event) => event.preventDefault(), {
      capture: true,
      once: true,
    }),
  );
  await back.click();
  await expect
    .poll(uploads, { timeout: 10_000 })
    .toContain('"destination_path":"/"');

  // The second click is untouched and must really leave the page.
  await back.click();
  await expect(page).toHaveURL(/\/$/);
  expect(uploads()).not.toContain(marker);
});

test("pointer positions over the signup form are never sent", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(60_000);
  const uploads = await recordUploads(page, context, baseURL, { replay: true });
  await context.routeWebSocket(/.*/, () => undefined);
  await page.setViewportSize({ width: 1280, height: 900 });
  await acceptAnalytics(page);
  const heading = page.getByRole("heading", { level: 1 });
  const clickHeading = async () => {
    await heading.click();
    return uploads();
  };
  // Replay must be running before the checkbox is used.
  await expect
    .poll(clickHeading, { timeout: 15_000 })
    .toContain('"initialOffset"');

  const checkbox = page.getByRole("checkbox", {
    name: "a3.lol product updates",
  });
  await checkbox.check();
  const box = (await checkbox.boundingBox())!;
  // Move the form away from the queued position before the batch is sent.
  await page.setViewportSize({ width: 390, height: 844 });
  await heading.click();

  // Later data from a page without a form proves that heatmaps and replay still
  // work and that everything queued on the homepage was processed.
  await page.getByRole("link", { name: "about", exact: true }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect
    .poll(clickHeading, { timeout: 15_000 })
    .toContain('"/about":[{"target_fixed"');
  await expect
    .poll(uploads, { timeout: 10_000 })
    .toMatch(/"payload":\{"href":"https?:\/\/[^"/]+\/about"/);

  const heatmapPages = Array.from(
    uploads().matchAll(/"([^"]+)":\[\{"target_fixed"/g),
    ([, path]) => path,
  );
  expect(new Set(heatmapPages)).toEqual(new Set(["/about"]));

  expect(uploads()).not.toContain('"positions":[');
  const replayClicks = Array.from(
    uploads().matchAll(/"source":2,[^{}]*?"x":([\d.]+),"y":([\d.]+)/g),
    ([, x, y]) => ({ x: Number(x), y: Number(y) }),
  );
  expect(replayClicks.length).toBeGreaterThan(0);
  expect(
    replayClicks.filter(
      ({ x, y }) =>
        x >= box.x &&
        x <= box.x + box.width &&
        y >= box.y &&
        y <= box.y + box.height,
    ),
  ).toEqual([]);
});

test("accepted visits share one identity until the choice is gone", async ({
  page,
  context,
  baseURL,
}) => {
  const uploads = await recordUploads(page, context, baseURL);
  await context.routeWebSocket(/.*/, () => undefined);
  const readIdentity = async () => {
    const record = JSON.parse((await readStoredRecord(page)) ?? "{}") as {
      $device_id?: unknown;
      distinct_id?: unknown;
    };
    return { device: record.$device_id, distinct: record.distinct_id };
  };

  await acceptAnalytics(page);
  const first = await readIdentity();
  expect(first.device).toBeTruthy();
  expect(first.distinct).toBeTruthy();

  await page.goto("/about");
  await expect.poll(uploads, { timeout: 10_000 }).toContain('"path":"/about"');
  expect(await readIdentity()).toEqual(first);

  await page.evaluate(() => localStorage.removeItem("analytics-consent"));
  await page.goto("/cookies");
  await expect.poll(() => readStoredRecord(page)).toBeNull();
});
