// "Need ideas?": activity suggestions that need no outside service.
//
// A small hand-picked list, filtered by season and group size and turned over
// each week so the group sees something new. Seasons are the northern
// hemisphere's (Waddle's groups so far); anything with `any` fits all year.
// Each suggestion is only a starting point: tapping it adds an idea the group
// can edit and vote on.

const CATALOG = [
  { title: "Picnic in the park", tag: "OUTDOORS", seasons: ["spring", "summer"], description: "Everyone brings one thing to share." },
  { title: "Sunset walk", tag: "OUTDOORS", seasons: ["spring", "summer", "fall"], description: "Pick a spot with a view and a snack stop on the way." },
  { title: "Bike ride", tag: "ACTIVE", seasons: ["spring", "summer", "fall"], description: "An easy loop with a coffee at the end." },
  { title: "Beach day", tag: "OUTDOORS", seasons: ["summer"], description: "Sunscreen, a speaker and a cooler." },
  { title: "Outdoor movie night", tag: "CHILL", seasons: ["summer"], description: "A park screening, or a projector in someone's backyard." },
  { title: "Farmers' market morning", tag: "FOOD", seasons: ["spring", "summer", "fall"], description: "Wander, taste things, maybe cook with what you find." },
  { title: "Apple or pumpkin picking", tag: "OUTDOORS", seasons: ["fall"], description: "A day trip to a farm just outside the city." },
  { title: "Fall colours hike", tag: "ACTIVE", seasons: ["fall"], description: "A trail with good leaves and an easy pace." },
  { title: "Ice skating", tag: "ACTIVE", seasons: ["winter"], description: "An outdoor rink, then hot chocolate." },
  { title: "Holiday market", tag: "OUTDOORS", seasons: ["winter"], description: "Lights, mulled cider and small gifts." },
  { title: "Cozy soup night", tag: "FOOD", seasons: ["fall", "winter"], description: "One pot, everyone brings bread or toppings." },
  { title: "Board game night", tag: "CHILL", seasons: ["any"], description: "Someone's place or a board game café." },
  { title: "Potluck dinner", tag: "FOOD", seasons: ["any"], description: "Pick a theme so the dishes go together." },
  { title: "Try a new restaurant", tag: "FOOD", seasons: ["any"], description: "Somewhere none of you has been yet." },
  { title: "Brunch", tag: "FOOD", seasons: ["any"], description: "A late start and a long table." },
  { title: "Karaoke", tag: "NIGHT OUT", seasons: ["any"], min: 3, description: "A private room so everyone gets a turn." },
  { title: "Trivia night", tag: "NIGHT OUT", seasons: ["any"], min: 3, max: 8, description: "Find a bar with a weekly quiz and make a team." },
  { title: "Bowling", tag: "ACTIVE", seasons: ["any"], min: 3, description: "Shoes, fries, bragging rights." },
  { title: "Escape room", tag: "ACTIVE", seasons: ["any"], min: 3, max: 8, description: "An hour to get out together." },
  { title: "Museum or gallery visit", tag: "CULTURE", seasons: ["any"], description: "Check for a free or late-opening night." },
  { title: "Cooking night", tag: "FOOD", seasons: ["any"], description: "Pick a cuisine and make it together." },
  { title: "Movie marathon", tag: "CHILL", seasons: ["any"], description: "Pick a series or a theme and snacks." },
  { title: "Climbing gym", tag: "ACTIVE", seasons: ["any"], description: "Bouldering works for all levels." },
  { title: "Pottery or paint class", tag: "CULTURE", seasons: ["any"], description: "Make something and take it home." },
  { title: "Live music", tag: "NIGHT OUT", seasons: ["any"], description: "A small venue or an open mic." },
  { title: "Comedy show", tag: "NIGHT OUT", seasons: ["any"], description: "Stand-up or improv, then food after." },
  { title: "Coffee and a long walk", tag: "CHILL", seasons: ["any"], max: 4, description: "Low-key catch-up, easy to fit in." },
  { title: "Day trip", tag: "OUTDOORS", seasons: ["spring", "summer", "fall"], description: "A small town or a lake within two hours." },
];

/** "winter" | "spring" | "summer" | "fall" for a date, northern hemisphere. */
export function seasonOf(date = new Date()) {
  const month = new Date(date).getMonth();
  if (month === 11 || month <= 1) return "winter";
  if (month <= 4) return "spring";
  if (month <= 7) return "summer";
  return "fall";
}

function weekNumber(date) {
  return Math.floor(new Date(date).getTime() / (7 * 86400000));
}

/**
 * Up to `count` ideas that fit the season and the group's size and that the
 * group doesn't already have. Season-specific ones come first; the order turns
 * over each week.
 */
export function suggestActivities({ now = new Date(), groupSize = 0, existingTitles = [], count = 6 } = {}) {
  const season = seasonOf(now);
  const taken = new Set(existingTitles.map((title) => String(title).trim().toLowerCase()));
  const fits = CATALOG.filter(
    (item) =>
      (item.seasons.includes(season) || item.seasons.includes("any")) &&
      !taken.has(item.title.toLowerCase()) &&
      (!groupSize || ((item.min || 1) <= groupSize && groupSize <= (item.max || Infinity)))
  );
  const turn = (list) => {
    if (!list.length) return list;
    const shift = weekNumber(now) % list.length;
    return [...list.slice(shift), ...list.slice(0, shift)];
  };
  const seasonal = turn(fits.filter((item) => !item.seasons.includes("any")));
  const always = turn(fits.filter((item) => item.seasons.includes("any")));
  // Two seasonal picks, then the rest from the all-year list.
  const picked = [...seasonal.slice(0, 2), ...always, ...seasonal.slice(2)].slice(0, count);
  return picked.map(({ title, tag, description }) => ({ title, tag, description, season }));
}
