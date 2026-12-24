import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STYLES, DEFAULT_STYLE, normalizeStyle, themeForStyle, styleThemeColor } from "../lib/styles.js";

test("Pebble Pop is the default and unknown styles fall back to it", () => {
  assert.equal(DEFAULT_STYLE, "pebble-pop");
  assert.equal(normalizeStyle("night-out"), "night-out");
  assert.equal(normalizeStyle("classic"), "classic");
  assert.equal(normalizeStyle("neon"), "pebble-pop");
  assert.equal(normalizeStyle(null), "pebble-pop");
});

test("the three new looks set their own light or dark; Classic follows Appearance", () => {
  assert.equal(themeForStyle("pebble-pop", "dark"), "light");
  assert.equal(themeForStyle("ice-clear", "dark"), "light");
  assert.equal(themeForStyle("night-out", "light"), "dark");
  assert.equal(themeForStyle("classic", "dark"), "dark");
  assert.equal(themeForStyle("classic", "light"), "light");
});

test("browser chrome colour matches each look", () => {
  assert.equal(styleThemeColor("night-out", "#f4eee6"), "#0f0f12");
  assert.equal(styleThemeColor("classic", "#16120f"), "#16120f");
  for (const { id } of STYLES) assert.match(styleThemeColor(id, "#000000"), /^#[0-9a-f]{6}$/);
});

test("every new look has a stylesheet block, and the boot script knows every style", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const { id, dark } of STYLES.filter((s) => s.id !== "classic")) {
    // The look's values also apply to the picker's preview card, so the selector is a list.
    assert.match(css, new RegExp(`:root\\[data-style="${id}"\\][^{]*\\{[^}]*--s-primary:`));
    assert.match(html, new RegExp(`"${id}":\\["${dark ? "dark" : "light"}"`));
  }
  assert.match(html, /s=s in m\?s:"pebble-pop"/);
});

test("styles change looks only: no style rule hides or shows anything", () => {
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const rules = css.split("\n").filter((line) => line.includes("data-style"));
  for (const rule of rules) assert.doesNotMatch(rule, /display:\s*none|visibility:\s*hidden|content:/);
});
