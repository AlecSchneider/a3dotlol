// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GoalRuler } from "./goal-ruler";

describe("goal ruler", () => {
  it.each([
    [0, "margin-left:0%", "€100,000 to go"],
    [50_000, "margin-left:50%", "€50,000 to go"],
    [75_000, "margin-right:25%", "€25,000 to go"],
    [100_000, "margin-right:0%", "€0 to go"],
    [120_000, "margin-right:0%", "€0 to go"],
  ])(
    "keeps the label and marker on the track at €%i",
    (earned, edge, label) => {
      const markup = renderToStaticMarkup(createElement(GoalRuler, { earned }));
      const progress = Math.min(earned / 1_000, 100);

      expect(markup).toContain(edge);
      expect(markup).toContain(label);
      expect(markup).toContain(`left:min(${progress}%, 100% - 0.25rem)`);
    },
  );
});
