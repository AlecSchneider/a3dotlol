import { ConvexReactClient } from "convex/react";

export { api } from "../../convex/_generated/api";

const url = process.env.NEXT_PUBLIC_CONVEX_URL;
if (typeof window === "undefined" || !url) {
  throw new Error("Form client unavailable.");
}

// Imported on demand by browser event handlers only. All three forms share
// this module across navigations; the first submission opens the socket.
export const client = new ConvexReactClient(url);
