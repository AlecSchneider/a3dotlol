import type { MetadataRoute } from "next";

import { publicRoutes } from "~/lib/public-routes";
import { siteConfig } from "~/lib/seo";

const siteUrl = siteConfig.url;

export default function sitemap(): MetadataRoute.Sitemap {
  return publicRoutes.map((route, index) => ({
    url: `${siteUrl}${route === "/" ? "" : route}`,
    changeFrequency: route === "/stack" ? "weekly" : "monthly",
    priority: index === 0 ? 1 : 0.7,
  }));
}
