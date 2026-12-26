import { expect, test } from "@playwright/test";

import { otherApps } from "../src/lib/ledger";
import { heatmapRoutes } from "../src/lib/public-routes";

test.beforeEach(async ({ context, baseURL }) => {
  // Never connect to production or a real backend. The SDK still runs in the
  // browser; only its external transport is replaced.
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    // The image optimizer would fetch YouTube thumbnails from the server.
    if (url.origin === baseURL && url.pathname !== "/_next/image") {
      return route.continue();
    }
    if (url.hostname.endsWith(".posthog.com")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    }
    return route.abort();
  });
  await context.routeWebSocket(/.*/, () => undefined);
});

test("hydrated navigation works without page errors or horizontal overflow", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Vibe coding my way to €100,000.",
  );
  await page
    .getByRole("button", { name: "Decline analytics", exact: true })
    .click();
  await page.getByRole("link", { name: "The €100k app challenge" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "my other apps" }).click();
  await expect(page).toHaveURL(/\/#other-apps$/);
  await expect(
    page.getByRole("heading", { name: "Other apps" }),
  ).toBeInViewport();
  expect(errors).toEqual([]);
});

test("analytics stays off until consent, and withdrawal persists across navigation and reload", async ({
  page,
}) => {
  let analyticsRequests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).hostname.endsWith(".posthog.com"))
      analyticsRequests++;
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Accept analytics" }),
  ).toBeVisible();
  expect(analyticsRequests).toBe(0);
  await page
    .getByRole("button", { name: "Decline analytics", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Accept analytics" }),
  ).toHaveCount(0);
  expect(analyticsRequests).toBe(0);
  await page.goto("/cookies");
  const status = page.getByTestId("analytics-consent-status");
  const allow = page.getByRole("button", { name: "Allow analytics" });
  const decline = page.getByRole("button", {
    name: "Decline analytics",
    exact: true,
  });
  await expect(status).toContainText("analytics is declined");
  await expect(decline).toHaveAttribute("aria-pressed", "true");
  await allow.click();
  await expect(status).toContainText("analytics is allowed");
  await expect(allow).toHaveAttribute("aria-pressed", "true");
  await expect(decline).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => analyticsRequests).toBeGreaterThan(0);
  await decline.click();
  await expect(status).toContainText("analytics is declined");
  await page.reload();
  await expect(status).toContainText("analytics is declined");
  const afterWithdrawal = analyticsRequests;
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(analyticsRequests).toBe(afterWithdrawal);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("analytics-consent") ?? "{}") as {
          choice?: string;
        },
    ),
  ).toMatchObject({ choice: "declined" });
});

test("prefetch leaves analytics until acceptance and Convex until form focus", async ({
  page,
  request,
  baseURL,
}) => {
  const scripts = new Map<string, Promise<string>>();
  page.on("request", (sent) => {
    const url = new URL(sent.url());
    if (
      url.origin === baseURL &&
      url.pathname.endsWith(".js") &&
      !scripts.has(url.href)
    ) {
      scripts.set(
        url.href,
        request.get(url.href).then((response) => response.text()),
      );
    }
  });
  const downloaded = async (marker: string) =>
    (await Promise.all(scripts.values())).some((source) =>
      source.includes(marker),
    );
  const analyticsDownloaded = () => downloaded("https://eu.i.posthog.com");
  const convexDownloaded = () => downloaded("ConvexReactClient");

  await page.goto("/");
  const accept = page.getByRole("button", { name: "Accept analytics" });
  await expect(accept).toBeVisible();
  // Includes the code Next prefetches for linked pages.
  await page.waitForLoadState("networkidle");
  expect(scripts.size).toBeGreaterThan(0);
  expect(await analyticsDownloaded()).toBe(false);

  await accept.click();
  await expect.poll(analyticsDownloaded).toBe(true);
  expect(await convexDownloaded()).toBe(false);
  await page.getByLabel("Email address", { exact: true }).focus();
  await expect.poll(convexDownloaded).toBe(true);
});

test("a withdrawal that cannot be saved still ends analytics for later visits", async ({
  page,
}) => {
  await page.goto("/cookies");
  const status = page.getByTestId("analytics-consent-status");
  await page.getByRole("button", { name: "Allow analytics" }).click();
  await expect(status).toContainText("analytics is allowed");
  await page.evaluate(() => {
    Object.defineProperty(Storage.prototype, "setItem", {
      value: () => {
        throw new DOMException("Storage is full", "QuotaExceededError");
      },
    });
  });
  await page
    .getByRole("button", { name: "Decline analytics", exact: true })
    .click();
  await expect(status).toContainText("analytics is declined");
  await page.reload();
  await expect(status).toContainText("no choice has been saved");
});

test("signup purposes start unchecked and block submission without explicit choice", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Decline analytics", exact: true })
    .click();
  for (const checkbox of await page.getByRole("checkbox").all()) {
    await expect(checkbox).not.toBeChecked();
  }
  await page
    .getByLabel("Email address", { exact: true })
    .fill("browser-test@example.com");
  await page.getByRole("button", { name: "save email choices" }).click();

  const purposes = page.getByRole("group", { name: "Email purposes" });
  const productUpdates = purposes.getByRole("checkbox").first();
  await expect(purposes.getByRole("alert")).toHaveText(
    "Choose at least one type of email update.",
  );
  await expect(productUpdates).toBeFocused();
  await productUpdates.check();
  await expect(purposes.getByRole("alert")).toHaveCount(0);

  await page.getByText("Withdraw both email consents", { exact: true }).click();
  await expect(page.getByLabel("Registered email address")).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("other apps are linked and match the structured data", async ({
    page,
  }) => {
    const apps = otherApps.map(({ href, name }) => ({ name, url: href }));
    await page.goto("/");
    const section = page.getByRole("region", { name: "Other apps" });
    await expect(section).toHaveAttribute("id", "other-apps");
    await expect(section.getByRole("link")).toHaveText(
      apps.map((app) => app.name),
    );
    for (const app of apps) {
      await expect(
        section.getByRole("link", { name: app.name, exact: true }),
      ).toHaveAttribute("href", app.url);
    }

    const jsonLd = JSON.parse(
      (await page
        .locator('script[type="application/ld+json"]')
        .textContent()) ?? "{}",
    ) as {
      "@graph": {
        "@id": string;
        "@type": string;
        itemListElement?: {
          item: { description: string; name: string };
          position: number;
        }[];
      }[];
    };
    const findNode = (type: string) =>
      jsonLd["@graph"].find((node) => node["@type"] === type);
    const creatorId = "https://a3.lol/#alec-schneider";
    expect(findNode("Person")?.["@id"]).toBe(creatorId);
    const entries = findNode("ItemList")?.itemListElement ?? [];
    expect(entries).toMatchObject(
      apps.map((app, index) => ({
        position: index + 1,
        item: {
          "@type": "CreativeWork",
          ...app,
          creator: { "@id": creatorId },
        },
      })),
    );
    for (const { item } of entries) {
      const row = section.getByRole("listitem").filter({
        has: page.getByRole("link", { name: item.name, exact: true }),
      });
      await expect(row.locator("p")).toHaveText(item.description);
    }
  });

  test("no form accepts input or can put it in the URL", async ({ page }) => {
    for (const [route, forms] of [
      ["/", 2],
      ["/contact", 1],
      ["/support", 1],
    ] as const) {
      await page.goto(route);
      await expect(page.locator("form")).toHaveCount(forms);
      await expect(page.locator("form[method=post]")).toHaveCount(forms);
      await expect(page.locator("form button[disabled]")).toHaveCount(forms);
      await expect(
        page.locator(
          "form input:not([disabled]), form textarea:not([disabled]), form button:not([disabled])",
        ),
      ).toHaveCount(0);
    }
  });

  test("pages that send heatmaps have no form", async ({ page }) => {
    for (const route of heatmapRoutes) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("form, input, textarea, select")).toHaveCount(
        0,
      );
    }
  });
});

test("contact validates, recovers from failure and reuses the connection on support", async ({
  page,
}) => {
  let connections = 0;
  let submissions = 0;
  await page.routeWebSocket(/.*/, (socket) => {
    connections++;
    socket.onMessage((data) => {
      const message = JSON.parse(String(data)) as {
        type: string;
        requestId: number;
      };
      if (message.type !== "Action") return;
      const success = ++submissions > 1;
      socket.send(
        JSON.stringify({
          type: "ActionResponse",
          requestId: message.requestId,
          success,
          result: success ? { status: "sent" } : "Simulated service failure",
          logLines: [],
        }),
      );
    });
  });

  await page.goto("/contact");
  await page
    .getByRole("button", { name: "Decline analytics", exact: true })
    .click();
  await page.getByRole("button", { name: "send message" }).click();
  expect(
    await page
      .getByLabel("Email", { exact: true })
      .evaluate((input: HTMLInputElement) => input.validity.valueMissing),
  ).toBe(true);
  const email = page.getByLabel("Email", { exact: true });
  const message = page.getByLabel("Message", { exact: true });
  const send = page.getByRole("button", { name: "send message" });
  const fillForm = async () => {
    await email.fill("browser-test@example.com");
    await message.fill("Synthetic local browser test");
  };
  await fillForm();
  expect(connections).toBe(0);
  await send.click();
  await expect(page.getByRole("status")).toContainText(
    "The message could not be sent.",
  );
  await expect(send).toBeEnabled();
  await expect(message).toHaveValue("Synthetic local browser test");
  await send.click();
  await expect(page.getByRole("status")).toContainText("your message was sent");
  await expect(message).toHaveValue("");

  await page.getByRole("link", { name: "support", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Support request" }),
  ).toBeVisible();
  await fillForm();
  await send.click();
  await expect(page.getByRole("status")).toContainText("your message was sent");
  expect(submissions).toBe(3);
  expect(connections).toBe(1);
});
