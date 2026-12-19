// config.js — every catalogue the air post flies by: aircraft, refits,
// feats and the twelve sorties. Pure data, no behaviour, so the hangar,
// the physics and the debrief all read the same numbers.

export const TITLE = "SABLE REEF AIR POST";
export const TAGLINE = "Dawn mail, medicine and mercy over a black-sand reef";

// Four aircraft. Speeds in knots, climb in feet per minute at full
// throttle, stall in knots, tank in gallons, burn in gallons per hour.
export const AIRCRAFT = [
  { id: "kestrel", name: "Kestrel K-2 'Postie'", role: "High-wing mail plane",
    cruise: 118, vmax: 152, climb: 780, stall: 46, turn: 1.0, tank: 42,
    burn: 9.5, hull: 100, colour: "#e8b13c", accent: "#27354d",
    blurb: "Forgiving, frugal, lands on a salt pan. The postie's friend." },
  { id: "tern", name: "Tern T-7 Floatplane", role: "Lagoon floatplane",
    cruise: 104, vmax: 134, climb: 640, stall: 42, turn: 0.88, tank: 54,
    burn: 11, hull: 115, colour: "#dfe6ea", accent: "#b3402e",
    blurb: "Floats for lagoon pickups; draggy, but she shrugs off chop." },
  { id: "merlin", name: "Merlin M-9 'Courier'", role: "Fast twin courier",
    cruise: 168, vmax: 214, climb: 1250, stall: 62, turn: 0.82, tank: 88,
    burn: 24, hull: 90, colour: "#7fb2c9", accent: "#173a4d",
    blurb: "Twin engines, thirsty, quick. Short strips demand respect." },
  { id: "albatross", name: "Albatross A-1 'Mule'", role: "Heavy cargo lifter",
    cruise: 96, vmax: 122, climb: 520, stall: 50, turn: 0.7, tank: 120,
    burn: 19, hull: 160, colour: "#9db380", accent: "#3d4a2a",
    blurb: "Carries a clinic in the back. Turns like a laden barge." },
];

// Eighteen refits. Each costs stamps (career points), fits one slot, and
// nudges real flight numbers in aircraft.js — none of them is cosmetic.
export const REFITS = [
  { id: "tundra", slot: "gear", name: "Tundra tyres", cost: 2, note: "Softer rough-strip landings", fx: { gear: 0.55 } },
  { id: "skis", slot: "gear", name: "Salt-pan skis", cost: 3, note: "Brakes bite on sand and salt", fx: { brake: 1.5 } },
  { id: "belly", slot: "hull", name: "Belly keel plate", cost: 3, note: "Hull takes half the scraping", fx: { hull: 0.5 } },
  { id: "spar", slot: "wing", name: "Reinforced spar", cost: 4, note: "Wings forgive hard arrivals", fx: { wing: 0.5 } },
  { id: "cowling", slot: "engine", name: "Armoured cowling", cost: 4, note: "Engine shrugs off debris", fx: { engine: 0.5 } },
  { id: "tank", slot: "fuel", name: "Ferry tank +18 gal", cost: 4, note: "More fuel, more weight", fx: { tank: 18, climb: 0.94 } },
  { id: "lean", slot: "fuel", name: "Lean-mixture kit", cost: 5, note: "Burns 18% less fuel", fx: { burn: 0.82 } },
  { id: "prop", slot: "engine", name: "Climb prop", cost: 5, note: "+18% climb, -6 kt top end", fx: { climb: 1.18, vmax: -6 } },
  { id: "speedprop", slot: "engine", name: "Cruise prop", cost: 5, note: "+10 kt top end, lazier climb", fx: { vmax: 10, climb: 0.9 } },
  { id: "flaps", slot: "wing", name: "Fowler flaps", cost: 4, note: "Stall 6 kt slower, draggier", fx: { stall: -6 } },
  { id: "aileron", slot: "wing", name: "Frise ailerons", cost: 4, note: "Rolls 25% keener", fx: { turn: 1.25 } },
  { id: "gyro", slot: "panel", name: "Storm gyro", cost: 3, note: "Gauges stay true in turbulence", fx: { gyro: 1 } },
  { id: "radio", slot: "panel", name: "Lighthouse radio", cost: 3, note: "Objective arrow reaches further", fx: { radio: 1 } },
  { id: "lamp", slot: "panel", name: "Dawn landing lamp", cost: 2, note: "Strip glows on final approach", fx: { lamp: 1 } },
  { id: "feather", slot: "engine", name: "Auto-feather unit", cost: 6, note: "Dead engine drags far less", fx: { feather: 1 } },
  { id: "pump", slot: "fuel", name: "Crossfeed pump", cost: 3, note: "Bingo warning comes earlier", fx: { bingo: 1.6 } },
  { id: "harness", slot: "hull", name: "Cargo harness", cost: 2, note: "Mail survives rough handling", fx: { cargo: 1 } },
  { id: "paint", slot: "hull", name: "Reef-signal paint", cost: 2, note: "Rescue sorties score +25%", fx: { rescue: 1.25 } },
];

// Twenty feats: checked live in missions.js, banked in the career file.
export const FEATS = [
  "First Post — finish any sortie", "Greased It — land with grade S",
  "Thread the Needle — fly 6 rings in one sortie",
  "Bingo Nerves — land with under 4 gallons aboard",
  "Storm Runner — finish the storm ferry",
  "Night Owl — land after the dawn lamp matters",
  "Feather Touch — touchdown under 60 fpm sink",
  "Centreline Saint — touchdown within 8 ft of centre",
  "Slow Hand — fly a whole minute below 60 kt",
  "High Post — climb above 4,500 ft",
  "Reef Runner — visit 4 islands in one sortie",
  "Dead-Stick — land with the engine stopped",
  "Crosswind Crab — land in 18 kt of crosswind",
  "Full Satchel — drop 4 mail bundles cleanly",
  "Medevac Angel — finish a medevac with hull intact",
  "Caldera Kisser — ring the caldera rim",
  "Salt Flat Slider — stop on a salt pan",
  "Four Frames — fly all 4 aircraft",
  "Master Rigger — equip 6 refits at once",
  "Postmaster — finish all 12 sorties",
];

// Twelve sorties. kind drives the objective logic; wind in knots,
// storm 0..1, start "strip" or "air", pay in stamps for a clean finish.
export const SORTIES = [
  { id: "dawn-rings", name: "1 · Dawn Ring Run", kind: "rings", rings: 6,
    wind: 6, storm: 0, start: "air", pay: 4, brief: "Thread six brass rings over the reef before the mail boat wakes." },
  { id: "mail-drop", name: "2 · Mail Drop: Gull Cay", kind: "drops", drops: 3,
    wind: 9, storm: 0, start: "strip", pay: 5, brief: "Take off, drop three mail bundles on the marked beaches, come home." },
  { id: "short-strip", name: "3 · The Short Strip", kind: "land", strip: "gull",
    wind: 8, storm: 0, start: "air", pay: 5, brief: "Put her down on Gull Cay's 900 ft of black sand. Brakes earn their keep." },
  { id: "lighthouse", name: "4 · Lighthouse Circuit", kind: "rings", rings: 8,
    wind: 12, storm: 0.15, start: "air", pay: 6, brief: "Eight rings, three lighthouses, one rising crosswind." },
  { id: "medevac", name: "5 · Medevac: Salt Pan Clinic", kind: "land", strip: "salt",
    wind: 10, storm: 0, start: "strip", pay: 7, brief: "Collect the clinic crate from the salt pans and bring it home gently." },
  { id: "storm-ferry", name: "6 · Storm Front Ferry", kind: "land", strip: "caldera",
    wind: 22, storm: 0.85, start: "air", pay: 10, brief: "Punch through the storm front and land on the caldera shelf." },
  { id: "fire-spot", name: "7 · Fire-Spotting Patrol", kind: "rings", rings: 7,
    wind: 11, storm: 0.2, start: "strip", pay: 7, brief: "Mark seven smoke columns around the caldera rim." },
  { id: "heavy-lift", name: "8 · Heavy Lift: Clinic Roof", kind: "drops", drops: 4,
    wind: 13, storm: 0.1, start: "strip", pay: 8, brief: "Four heavy bundles, four beaches, no second passes promised." },
  { id: "crosswind", name: "9 · Crosswind Exam", kind: "land", strip: "home",
    wind: 20, storm: 0.3, start: "air", pay: 8, brief: "The examiner wants a crab, a kick, and a centreline. 20 kt across." },
  { id: "caldera", name: "10 · Caldera Rim Rings", kind: "rings", rings: 9,
    wind: 15, storm: 0.35, start: "air", pay: 9, brief: "Nine rings around the smoking rim. Mind the downdraughts." },
  { id: "bingo", name: "11 · Bingo Fuel", kind: "land", strip: "home",
    wind: 9, storm: 0.1, start: "air", fuel: 0.16, pay: 9, brief: "You start nearly dry. Throttle discipline is the whole exam." },
  { id: "postmaster", name: "12 · The Postmaster's Round", kind: "mixed", rings: 5, drops: 2,
    wind: 16, storm: 0.5, start: "strip", pay: 14, brief: "Rings, drops, a storm shoulder, and a landing to sign it off." },
];

export const KEYS_HELP = [
  "W/S throttle · Shift/Ctrl fine throttle",
  "Arrows or A/D pitch & roll · mouse steers too",
  "Space flaps/brake · G gear · C camera",
  "B drop mail · P pause · R restart · M mute",
];
