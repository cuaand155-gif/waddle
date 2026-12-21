// Sample Toronto places for the Waddle Eats prototype.
// These are made-up restaurants placed in real neighbourhoods, so the taste
// and group logic can be tried without a paid places API. Phase 2 replaces
// them with real data (see the concept doc).

export const SAMPLE_NOTICE = "Sample places for trying the idea. They are not real restaurants.";

// Approximate neighbourhood centres.
export const AREAS = {
  "kensington": { label: "Kensington Market", lat: 43.6547, lng: -79.4005 },
  "ossington": { label: "Ossington", lat: 43.6475, lng: -79.4200 },
  "queen-west": { label: "Queen West", lat: 43.6477, lng: -79.4030 },
  "annex": { label: "The Annex", lat: 43.6703, lng: -79.4070 },
  "chinatown": { label: "Chinatown", lat: 43.6529, lng: -79.3980 },
  "leslieville": { label: "Leslieville", lat: 43.6629, lng: -79.3333 },
  "danforth": { label: "The Danforth", lat: 43.6780, lng: -79.3500 },
  "distillery": { label: "Distillery District", lat: 43.6503, lng: -79.3596 },
  "liberty-village": { label: "Liberty Village", lat: 43.6380, lng: -79.4200 },
  "yorkville": { label: "Yorkville", lat: 43.6710, lng: -79.3900 },
  "north-york": { label: "North York Centre", lat: 43.7680, lng: -79.4130 },
  "scarborough": { label: "Scarborough Town Centre", lat: 43.7764, lng: -79.2580 },
};

export const CUISINES = [
  "italian", "japanese", "chinese", "korean", "thai", "vietnamese", "indian", "mexican",
  "middle eastern", "greek", "caribbean", "ethiopian", "american", "french", "portuguese", "vegan", "cafe", "pizza",
];

const raw = [
  ["Nonna's Back Room", "ossington", ["italian"], 3, ["cozy", "date night"], ["vegetarian"]],
  ["Rigatoni Social", "queen-west", ["italian"], 2, ["lively", "good for groups"], ["vegetarian", "gluten-free"]],
  ["Slice Theory", "kensington", ["pizza"], 1, ["quick bite", "late night"], ["vegetarian", "vegan"]],
  ["Hanami Counter", "annex", ["japanese"], 3, ["date night"], ["gluten-free"]],
  ["Ramen Lantern", "chinatown", ["japanese"], 2, ["quick bite", "late night"], ["vegetarian"]],
  ["Golden Dumpling House", "chinatown", ["chinese"], 1, ["good for groups", "late night"], ["vegetarian"]],
  ["Sichuan Ember", "north-york", ["chinese"], 2, ["lively", "good for groups"], ["vegetarian"]],
  ["Seoul Grill Club", "north-york", ["korean"], 3, ["lively", "good for groups"], ["gluten-free"]],
  ["Bibim Bar", "annex", ["korean"], 2, ["cozy", "quick bite"], ["vegetarian", "vegan", "gluten-free"]],
  ["Lemongrass Lane", "leslieville", ["thai"], 2, ["cozy", "patio"], ["vegetarian", "vegan", "gluten-free"]],
  ["Night Market Thai", "queen-west", ["thai"], 1, ["lively", "late night"], ["vegetarian", "halal"]],
  ["Pho Morning", "chinatown", ["vietnamese"], 1, ["quick bite"], ["gluten-free", "halal"]],
  ["Banh Mi Window", "kensington", ["vietnamese"], 1, ["quick bite"], ["vegetarian", "vegan"]],
  ["Saffron Table", "scarborough", ["indian"], 2, ["good for groups"], ["vegetarian", "vegan", "halal", "gluten-free"]],
  ["Masala Social", "danforth", ["indian"], 3, ["date night", "lively"], ["vegetarian", "halal"]],
  ["Taqueria Verde", "kensington", ["mexican"], 1, ["patio", "quick bite"], ["vegetarian", "vegan", "gluten-free"]],
  ["Casa Mezcal", "ossington", ["mexican"], 3, ["lively", "late night", "patio"], ["vegetarian", "gluten-free"]],
  ["Za'atar Kitchen", "danforth", ["middle eastern"], 2, ["good for groups", "patio"], ["vegetarian", "vegan", "halal"]],
  ["Shawarma Point", "scarborough", ["middle eastern"], 1, ["quick bite", "late night"], ["halal"]],
  ["Olive and Oregano", "danforth", ["greek"], 2, ["patio", "good for groups"], ["vegetarian", "gluten-free"]],
  ["Island Pot", "liberty-village", ["caribbean"], 2, ["lively", "good for groups"], ["halal", "gluten-free"]],
  ["Injera House", "danforth", ["ethiopian"], 2, ["cozy", "good for groups"], ["vegetarian", "vegan", "gluten-free"]],
  ["Smash and Fries", "liberty-village", ["american"], 1, ["quick bite", "late night"], ["vegetarian"]],
  ["The Brass Diner", "leslieville", ["american"], 2, ["cozy", "good for groups"], ["vegetarian", "gluten-free"]],
  ["Petit Bistro", "yorkville", ["french"], 4, ["date night", "cozy"], ["gluten-free"]],
  ["Maison Verte", "distillery", ["french", "vegan"], 3, ["date night", "patio"], ["vegetarian", "vegan", "gluten-free"]],
  ["Churrasco Corner", "ossington", ["portuguese"], 1, ["quick bite", "good for groups"], ["gluten-free"]],
  ["Green Bowl Co.", "queen-west", ["vegan"], 2, ["quick bite", "cozy"], ["vegetarian", "vegan", "gluten-free", "halal"]],
  ["Morning Ritual Cafe", "leslieville", ["cafe"], 1, ["cozy", "quick bite"], ["vegetarian", "vegan"]],
  ["Distillery Social Hall", "distillery", ["american", "italian"], 3, ["lively", "good for groups", "patio"], ["vegetarian", "gluten-free"]],
];

// Spread places a little around their area's centre so distances differ.
function jitter(index, scale) {
  const x = Math.sin(index * 12.9898) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * scale;
}

export const SAMPLE_PLACES = raw.map(([name, area, cuisines, price, vibes, diet], index) => ({
  id: `sample-${index + 1}`,
  name,
  area,
  cuisine: cuisines[0],
  cuisines,
  price,
  vibes,
  diet,
  lat: AREAS[area].lat + jitter(index, 0.006),
  lng: AREAS[area].lng + jitter(index + 100, 0.008),
}));
