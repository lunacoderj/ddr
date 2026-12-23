import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  DESIGN_SYSTEM_META,
  collegeColors,
  darkPalette,
  fontFamilies,
  getCollegeAccent,
  getNativeTheme,
  lightPalette,
  semanticColors,
  typography,
} from "./index.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(__dirname, "..");

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("@ddr/design-tokens", () => {
  it("matches exact Stitch project identity and typography", () => {
    assert.equal(DESIGN_SYSTEM_META.stitchProjectId, "3113432204029017224");
    assert.equal(fontFamilies.display, "Instrument Sans");
    assert.equal(fontFamilies.body, "Plus Jakarta Sans");
    assert.equal(fontFamilies.mono, "Spline Sans Mono");
    assert.equal(Object.keys(typography).length, 18);
  });

  it("preserves exact Stitch primary and college accent colors", () => {
    assert.equal(lightPalette.primary, "#340075");
    assert.equal(lightPalette.secondary, "#0051D5");
    assert.equal(lightPalette.background, "#FEF7FF");
    assert.equal(darkPalette.primary, "#D3BBFF");
    assert.equal(darkPalette.background, "#151219");
    assert.equal(collegeColors.paramedical.primary, "#6D28D9");
    assert.equal(collegeColors.nursing.primary, "#0F766E");
    assert.equal(collegeColors.physiotherapy.primary, "#1D4ED8");
  });

  it("provides AA contrast (>= 4.5:1) for core light and dark foreground/background pairs", () => {
    const pairs: Array<[string, string, string]> = [
      ["light primary", lightPalette.onPrimary, lightPalette.primary],
      ["light body", lightPalette.onBackground, lightPalette.background],
      ["light card", lightPalette.onSurface, lightPalette.surfaceContainerLowest],
      ["light error", lightPalette.onError, lightPalette.error],
      ["dark primary", darkPalette.onPrimary, darkPalette.primary],
      ["dark body", darkPalette.onBackground, darkPalette.background],
      ["dark card", darkPalette.onSurface, darkPalette.surfaceContainerLowest],
      ["success badge", semanticColors.success.onContainer, semanticColors.success.container],
      ["warning badge", semanticColors.warning.onContainer, semanticColors.warning.container],
      ["nursing badge", collegeColors.nursing.onContainer, collegeColors.nursing.container],
      ["physio badge", collegeColors.physiotherapy.onContainer, collegeColors.physiotherapy.container],
    ];
    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)} < 4.5`);
    }
  });

  it("exposes light/dark native themes and college accent selector", () => {
    assert.equal(getNativeTheme("light").scheme, "light");
    assert.equal(getNativeTheme("dark").scheme, "dark");
    assert.equal(getCollegeAccent("nursing", "light").primary, "#0F766E");
    assert.equal(getCollegeAccent("nursing", "dark").primary, "#5EEAD4");
  });

  it("generates tokens.css and tailwind-theme.css with light and dark blocks", () => {
    const css = readFileSync(resolve(pkgRoot, "tokens.css"), "utf8");
    assert.ok(css.includes("--ddr-primary: #340075;"));
    assert.ok(css.includes('[data-theme="dark"]'));
    assert.ok(css.includes("--ddr-primary: #D3BBFF;"));
    assert.ok(css.includes("--ddr-nursing: #0F766E;"));
    assert.ok(css.includes("prefers-reduced-motion: reduce"));

    const tw = readFileSync(resolve(pkgRoot, "tailwind-theme.css"), "utf8");
    assert.ok(tw.includes("@theme inline"));
    assert.ok(tw.includes("--color-primary: var(--ddr-primary);"));

    // Verify every var(--ddr-*) referenced in tailwind-theme.css and tailwind-preset.ts exists in tokens.css
    const preset = readFileSync(resolve(pkgRoot, "src/tailwind-preset.ts"), "utf8");
    const definedVars = new Set([...css.matchAll(/(--ddr-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
    for (const [sourceName, content] of [
      ["tailwind-theme.css", tw],
      ["tailwind-preset.ts", preset],
    ] as const) {
      for (const match of content.matchAll(/var\((--ddr-[a-z0-9-]+)\)/g)) {
        const varName = match[1]!;
        assert.ok(definedVars.has(varName), `${sourceName} references undefined CSS var ${varName}`);
      }
    }
  });
});
