import cormorantCss from "@fontsource-variable/cormorant-garamond/index.css?raw";
import garamondCss from "@fontsource-variable/eb-garamond/index.css?raw";
import { describe, expect, it } from "vitest";
import { ITEMS } from "../data/items";
import indexCss from "../index.css?raw";
import tokensCss from "./tokens.css?raw";

const PACKAGES: Record<string, string> = {
  "@fontsource-variable/cormorant-garamond": cormorantCss,
  "@fontsource-variable/eb-garamond": garamondCss,
};

// Only packages index.css really imports count as bundled.
const bundledFamilies = Object.entries(PACKAGES)
  .filter(([name]) => indexCss.includes(`@import "${name}"`))
  .flatMap(([, css]) => [...css.matchAll(/font-family: '([^']+)'/g)].map((m) => m[1]));
const firstFamily = (stack: string) => stack.split(",")[0].trim().replace(/['"]/g, "");

// A name that matches no bundled font fails silently: the browser just
// shows the fallback.
describe("reader fonts", () => {
  it("bundles the default reading font", () => {
    const stack = /--font-serif: ([^;]+);/.exec(tokensCss)?.[1] ?? "";
    expect(bundledFamilies).toContain(firstFamily(stack));
  });

  // Georgia is a system font that cannot be redistributed.
  it.each(ITEMS.filter((i) => i.slot === "reader-typeface" && i.id !== "typeface-georgia"))(
    "bundles the font for $name",
    (item) => {
      expect(bundledFamilies).toContain(firstFamily(item.apply["--font-serif"]));
    },
  );
});
