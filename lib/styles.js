// Waddle's looks, chosen in Settings and kept per device (like the colour palette).
// A style changes colours, type and corner radius only. It never changes what anyone can see.
// "classic" is the original warm look, where the Colour and Appearance choices apply.

export const STYLES = [
  { id: "pebble-pop", name: "Pebble Pop", blurb: "Soft pastels, round type, chunky cards.", dark: false, swatch: ["#f6f1ff", "#7a5cff"] },
  { id: "ice-clear", name: "Ice Clear", blurb: "Crisp white, one cool blue, hairline borders.", dark: false, swatch: ["#f4f7fb", "#1677ff"] },
  { id: "night-out", name: "Night Out", blurb: "Dark, loud headlines and electric lime.", dark: true, swatch: ["#0f0f12", "#c6ff3d"] },
  { id: "classic", name: "Classic", blurb: "The original warm look, with your colour and light or dark.", dark: null, swatch: ["#f4eee6", "#d4532e"] },
];

export const DEFAULT_STYLE = "pebble-pop";

export function normalizeStyle(id) {
  return STYLES.some((style) => style.id === id) ? id : DEFAULT_STYLE;
}

export function styleMeta(id) {
  return STYLES.find((style) => style.id === normalizeStyle(id));
}

/** The theme to paint for a style: its own for the three new looks, the Appearance choice for Classic. */
export function themeForStyle(id, appearanceTheme) {
  const meta = styleMeta(id);
  if (meta.dark === null) return appearanceTheme;
  return meta.dark ? "dark" : "light";
}

/** Browser chrome colour (<meta name="theme-color">): the style's background, or Classic's per theme. */
export function styleThemeColor(id, classicColor) {
  const meta = styleMeta(id);
  return meta.dark === null ? classicColor : meta.swatch[0];
}
