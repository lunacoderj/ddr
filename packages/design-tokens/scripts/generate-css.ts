import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  accentColors,
  collegeColors,
  darkPalette,
  darkSemanticOverrides,
  elevation,
  fontFamilies,
  layout,
  lightPalette,
  motion,
  radii,
  semanticColors,
  spacing,
  typography,
} from "../src/tokens.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(__dirname, "..");

function camelToKebab(str: string): string {
  return str.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

function paletteToCssVars(palette: Record<string, string>): string[] {
  return Object.entries(palette).map(([k, v]) => `  --ddr-${camelToKebab(k)}: ${v};`);
}

function groupVars(
  prefix: string,
  group: { primary: string; container: string; onContainer: string },
): string[] {
  return [
    `  --ddr-${prefix}: ${group.primary};`,
    `  --ddr-${prefix}-container: ${group.container};`,
    `  --ddr-on-${prefix}-container: ${group.onContainer};`,
  ];
}

const lightVars = [
  ...paletteToCssVars(lightPalette as unknown as Record<string, string>),
  `  --ddr-accent: ${accentColors.accent};`,
  `  --ddr-accent-container: ${accentColors.accentContainer};`,
  `  --ddr-on-accent-container: ${accentColors.onAccentContainer};`,
  ...groupVars("paramedical", collegeColors.paramedical),
  ...groupVars("nursing", collegeColors.nursing),
  ...groupVars("physio", collegeColors.physiotherapy),
  ...groupVars("gold-crest", semanticColors.goldCrest),
  ...groupVars("coral-rose", semanticColors.coralRose),
  ...groupVars("success", semanticColors.success),
  ...groupVars("warning", semanticColors.warning),
  ...groupVars("info", semanticColors.info),
  `  --ddr-shadow-card: ${elevation.cssCardShadow};`,
];

const darkVars = [
  ...paletteToCssVars(darkPalette as unknown as Record<string, string>),
  ...groupVars("accent", darkSemanticOverrides.accent),
  ...groupVars("paramedical", darkSemanticOverrides.college.paramedical),
  ...groupVars("nursing", darkSemanticOverrides.college.nursing),
  ...groupVars("physio", darkSemanticOverrides.college.physiotherapy),
  ...groupVars("gold-crest", darkSemanticOverrides.semantic.goldCrest),
  ...groupVars("coral-rose", darkSemanticOverrides.semantic.coralRose),
  ...groupVars("success", darkSemanticOverrides.semantic.success),
  ...groupVars("warning", darkSemanticOverrides.semantic.warning),
  ...groupVars("info", darkSemanticOverrides.semantic.info),
  `  --ddr-shadow-card: ${elevation.cssCardShadowDark};`,
];

const staticVars = [
  `  --ddr-font-display: "${fontFamilies.display}", system-ui, sans-serif;`,
  `  --ddr-font-body: "${fontFamilies.body}", system-ui, sans-serif;`,
  `  --ddr-font-mono: "${fontFamilies.mono}", ui-monospace, monospace;`,
  ...Object.entries(spacing).map(([k, v]) => `  --ddr-space-${camelToKebab(k)}: ${v}px;`),
  ...Object.entries(radii).map(([k, v]) => `  --ddr-radius-${k.toLowerCase()}: ${v}px;`),
  `  --ddr-layout-max-width: ${layout.desktopMaxWidth}px;`,
  `  --ddr-layout-sidebar-width: ${layout.adminSidebarWidth}px;`,
  `  --ddr-touch-min: ${layout.minTouchTarget}px;`,
  `  --ddr-touch-rec: ${layout.recommendedTouchTarget}px;`,
  `  --ddr-motion-state-duration: ${motion.stateChange.durationMs}ms;`,
  `  --ddr-motion-state-easing: ${motion.stateChange.easing};`,
  `  --ddr-motion-enter-duration: ${motion.surfaceEnter.durationMs}ms;`,
  `  --ddr-motion-enter-easing: ${motion.surfaceEnter.easing};`,
  `  --ddr-motion-exit-duration: ${motion.surfaceExit.durationMs}ms;`,
  `  --ddr-motion-exit-easing: ${motion.surfaceExit.easing};`,
];

const tokensCss = `/* GENERATED FROM packages/design-tokens/src/tokens.ts — DO NOT EDIT MANUALLY */
/* Source: Google Stitch project 3113432204029017224 (DDR Group of Institutions) */

:root {
  color-scheme: light;
${staticVars.join("\n")}
${lightVars.join("\n")}
}

[data-theme="dark"],
.dark {
  color-scheme: dark;
${darkVars.join("\n")}
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
${darkVars.join("\n")}
  }
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --ddr-motion-state-duration: 0ms;
    --ddr-motion-enter-duration: 0ms;
    --ddr-motion-exit-duration: 0ms;
  }
}
`;

// Tailwind v4 @theme inline block for Next.js projects adopting Tailwind v4
const colorKeys = [
  ...Object.keys(lightPalette).map(camelToKebab),
  "accent",
  "accent-container",
  "on-accent-container",
  "paramedical",
  "paramedical-container",
  "on-paramedical-container",
  "nursing",
  "nursing-container",
  "on-nursing-container",
  "physio",
  "physio-container",
  "on-physio-container",
  "gold-crest",
  "gold-crest-container",
  "on-gold-crest-container",
  "coral-rose",
  "coral-rose-container",
  "on-coral-rose-container",
  "success",
  "success-container",
  "on-success-container",
  "warning",
  "warning-container",
  "on-warning-container",
  "info",
  "info-container",
  "on-info-container",
];

const tailwindThemeCss = `/* GENERATED FROM packages/design-tokens/src/tokens.ts — Tailwind v4 @theme bridge */
@import "./tokens.css";

@theme inline {
${colorKeys.map((k) => `  --color-${k}: var(--ddr-${k});`).join("\n")}
  --font-display: var(--ddr-font-display);
  --font-body: var(--ddr-font-body);
  --font-title: var(--ddr-font-body);
  --font-label: var(--ddr-font-body);
  --font-mono: var(--ddr-font-mono);
  --radius-sm: var(--ddr-radius-sm);
  --radius-md: var(--ddr-radius-md);
  --radius-lg: var(--ddr-radius-lg);
  --radius-xl: var(--ddr-radius-xl);
  --radius-full: var(--ddr-radius-full);
  --shadow-card: var(--ddr-shadow-card);
${Object.entries(typography)
  .map(([k, t]) => `  --text-${camelToKebab(k)}: ${t.fontSize}px;`)
  .join("\n")}
}
`;

writeFileSync(resolve(pkgRoot, "tokens.css"), tokensCss, "utf8");
writeFileSync(resolve(pkgRoot, "tailwind-theme.css"), tailwindThemeCss, "utf8");
console.log("Generated tokens.css and tailwind-theme.css successfully.");
