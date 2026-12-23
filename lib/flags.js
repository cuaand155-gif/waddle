// Feature flags: a feature ships dark (off) until it is switched on here.
// Off by default; a flag only turns on when someone changes its value in this file
// or passes an explicit override (used by tests). Nothing reads a flag from the
// browser or from a group, so a guest or a shared link can't switch one on.
//
// Imported by the browser app and the serverless API, so keep it dependency-free.

export const FLAGS = Object.freeze({
  someday: false, // shared bucket list (lib/someday.js); no screen yet
});

export function flagOn(name, overrides = {}) {
  if (Object.prototype.hasOwnProperty.call(overrides, name)) return overrides[name] === true;
  return FLAGS[name] === true;
}
