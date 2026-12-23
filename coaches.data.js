// Tiki Tani: the surf coaches. This one list feeds the Surf page AND the lesson booking.
// It is the only file to edit when a coach joins, leaves or changes what they teach.
// (Once bookings are live, the booking Sheet's Coaches tab takes over from this file.)
//
// One { ... } block per coach, in the order they should appear:
//   name        The coach's name as it should read on the site. Each coach needs a different one.
//   areas       Where they teach: ["Canggu"], ["Uluwatu"] or both. Only their areas can be booked with them.
//   days        Days they work, e.g. ["Mon", "Tue"]. [] means every day.
//   off         Dates they are away, e.g. ["2027-03-19"].
//   specialties What they are best at, like "Turns" or "Kids and families". One or two, short. Every coach
//               takes every level, so never write who they are for.
//   photo       "assets/img/coaches/made.jpg", written from the site's main folder (portrait, 400px wide or more).
//               Leave "" for no photo: the row is then text only.
//   alt         (optional) One plain sentence describing the photo, for screen readers.
//   languages   Languages they teach in, e.g. ["English", "Bahasa Indonesia"]. Leave [] to hide.
//   line        One short sentence about them. Leave "" to hide it.
//   sample      true = not a real coach yet. The page says "Coach names To confirm" and booking tags them as samples.
//               Delete the line once the entry is real.
//
// The five below are samples, so the booking can be tried. They are not known people.

globalThis.TIKI_COACHES = [
  { name: "Sample coach 1", areas: ["Canggu"], days: [], off: [], specialties: ["Standing up"], photo: "", languages: [], line: "", sample: true },
  { name: "Sample coach 2", areas: ["Canggu"], days: [], off: [], specialties: ["Kids and families"], photo: "", languages: [], line: "", sample: true },
  { name: "Sample coach 3", areas: ["Canggu"], days: [], off: [], specialties: ["Turns"], photo: "", languages: [], line: "", sample: true },
  { name: "Sample coach 4", areas: ["Uluwatu"], days: [], off: [], specialties: ["Reading the reef"], photo: "", languages: [], line: "", sample: true },
  { name: "Sample coach 5", areas: ["Uluwatu"], days: [], off: [], specialties: ["Longboards"], photo: "", languages: [], line: "", sample: true }
];
