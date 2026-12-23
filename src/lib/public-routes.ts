// Every public page. The sitemap lists these, and analytics reports any other
// path as /404 because a mistyped or crafted address can contain private data.
export const publicRoutes = [
  "/",
  "/about",
  "/contact",
  "/cookies",
  "/impressum",
  "/privacy",
  "/stack",
  "/support",
] as const;

// Pages without a form. Heatmap positions carry no target, so positions from a
// page with a form could reveal which control was used.
export const heatmapRoutes = [
  "/about",
  "/cookies",
  "/impressum",
  "/privacy",
  "/stack",
] as const;
