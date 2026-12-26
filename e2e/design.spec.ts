import { expect, test, type Page } from "@playwright/test";

const routes = [
  "/",
  "/about",
  "/stack",
  "/contact",
  "/support",
  "/privacy",
  "/cookies",
  "/impressum",
  "/not-a-real-page",
];

test.beforeEach(async ({ context, baseURL }) => {
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    // The image optimizer would fetch YouTube thumbnails from the server.
    return url.origin === baseURL && url.pathname !== "/_next/image"
      ? route.continue()
      : route.abort();
  });
  await context.routeWebSocket(/.*/, () => undefined);
});

const consentBanner = (page: Page) =>
  page.getByRole("region", { name: "Analytics consent" });

async function settle(page: Page) {
  await expect(consentBanner(page)).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test("no route overflows horizontally or hides overflow", async ({ page }) => {
  test.setTimeout(60_000);
  for (const route of routes) {
    await page.goto(route);
    await settle(page);
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const result = await page.evaluate(() => ({
        clipped: [document.documentElement, document.body]
          .concat(Array.from(document.querySelectorAll<HTMLElement>("main")))
          .some((element) => getComputedStyle(element).overflowX !== "visible"),
        overflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      }));
      expect(result, `${route} at ${width}px`).toEqual({
        clipped: false,
        overflow: 0,
      });
    }
  }
});

for (const { width, height, maxShare, showsButton } of [
  { width: 320, height: 568, maxShare: 0.5, showsButton: false },
  { width: 390, height: 844, maxShare: 0.3, showsButton: true },
  { width: 1280, height: 900, maxShare: 0.2, showsButton: true },
]) {
  test(`consent banner leaves the hero and footer usable at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settle(page);

    const banner = (await consentBanner(page).boundingBox())!;
    expect(banner.height / height).toBeLessThanOrEqual(maxShare);

    const title = (await page
      .getByRole("heading", { level: 1 })
      .boundingBox())!;
    expect(title.y + title.height).toBeLessThanOrEqual(banner.y);
    if (showsButton) {
      const watch = (await page
        .getByRole("link", { name: "Watch on YouTube" })
        .boundingBox())!;
      expect(watch.y + watch.height).toBeLessThanOrEqual(banner.y);
    }

    const accept = (await page
      .getByRole("button", { name: "Accept analytics" })
      .boundingBox())!;
    const decline = (await page
      .getByRole("button", { name: "Decline analytics" })
      .boundingBox())!;
    expect(Math.abs(accept.width - decline.width)).toBeLessThan(1);
    expect(Math.abs(accept.height - decline.height)).toBeLessThan(1);

    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const coveredLinks = () =>
      page.locator("footer nav a").evaluateAll((footerLinks) =>
        footerLinks
          .filter((link) => {
            const box = link.getBoundingClientRect();
            return !link.contains(
              document.elementFromPoint(
                box.left + box.width / 2,
                box.top + box.height / 2,
              ),
            );
          })
          .map((link) => link.textContent),
      );
    await expect(page.locator("footer nav a")).toHaveCount(5);
    await expect.poll(coveredLinks).toEqual([]);
  });
}

test("standalone controls are at least 44px on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await settle(page);
  const undersized = await page
    .locator(
      "body > header a, main nav a, main table a, #other-apps a, main a[href='/stack'], [data-analytics-cta], footer nav a, button, summary",
    )
    .evaluateAll((controls) =>
      controls.flatMap((control) => {
        const { height, width } = control.getBoundingClientRect();
        const hidden = height === 0 && width === 0;
        return hidden || (height >= 43.5 && width >= 43.5)
          ? []
          : [`${control.textContent}: ${width}x${height}`];
      }),
    );
  expect(undersized).toEqual([]);
});

test("form fields are large enough to avoid iOS focus zoom", async ({
  page,
}) => {
  for (const route of ["/", "/contact", "/support"]) {
    await page.goto(route);
    const sizes = await page
      .locator("input:not([type=checkbox]):not([tabindex='-1']), main textarea")
      .evaluateAll((fields) =>
        fields.map((field) => parseFloat(getComputedStyle(field).fontSize)),
      );
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  }
});

test("ruler and ledger publish the same total", async ({ page }) => {
  await page.goto("/");
  const ledger = page.getByRole("table", { name: "Earnings per project" });
  const total = await ledger
    .getByRole("row", { name: /^Total/ })
    .getByRole("cell")
    .last()
    .innerText();
  expect(total).toBe("€0");

  const ruler = page.getByRole("figure");
  await expect(ruler).toContainText(`${total} earned so far`);
  await expect(ruler).toContainText("€100,000 the goal");
  await expect(ruler).toContainText("€100,000 to go");
});

test("only the subscribe link opens YouTube's subscribe prompt", async ({
  page,
}) => {
  const channel = "https://www.youtube.com/@VibeCodenBis100kEuro";
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Watch on YouTube" }),
  ).toHaveAttribute("href", channel);
  await page.goto("/about");
  await expect(
    page.getByRole("link", { name: "subscribe to me on YouTube" }),
  ).toHaveAttribute("href", `${channel}?sub_confirmation=1`);
});

test("the typeface loads from this site only", async ({ page, baseURL }) => {
  const fontOrigins = new Set<string>();
  page.on("request", (request) => {
    if (request.resourceType() === "font") {
      fontOrigins.add(new URL(request.url()).origin);
    }
  });
  await page.goto("/");
  await settle(page);
  expect([...fontOrigins]).toEqual([baseURL]);
  expect(
    await page.evaluate(() =>
      Array.from(document.fonts).some((font) => font.status === "loaded"),
    ),
  ).toBe(true);
});

test("a missing purpose is reported beside the choices", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Decline analytics", exact: true })
    .click();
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
});

test("unknown pages stay on brand in light and dark mode", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const response = await page.goto("/not-a-real-page");
    expect(response?.status()).toBe(404);
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("This page made €0.");
    await expect(title).toHaveCSS("color", "rgb(245, 245, 245)");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(5, 5, 5)",
    );
  }
  await page.getByRole("link", { name: "Back to a3.lol" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("landing page loads without layout shift", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "WebKit has no layout-shift entries");
  await page.goto("/");
  await settle(page);
  const shift = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            total += (entry as PerformanceEntry & { value: number }).value;
          }
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => resolve(total), 500);
      }),
  );
  expect(shift).toBeLessThan(0.01);
});
