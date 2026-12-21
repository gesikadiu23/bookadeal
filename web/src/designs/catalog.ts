/** The showcase designs, in order. `n` is the number in the URL: /design-1 … /design-5. */
export const designs = [
  {
    n: 1,
    name: "Feed",
    blurb: "A full-screen vertical feed of stays to swipe through, inspired by short-video apps. Each price drops to yours as you watch.",
  },
  {
    n: 2,
    name: "Stories",
    blurb: "Sunny and playful: tap through a city's best stays like stories, and see deals arrive like messages from hosts.",
  },
  {
    n: 3,
    name: "Swipe to bid",
    blurb: "One stay at a time. Swipe right to offer your budget, left to skip. An instant deal is a match.",
  },
  {
    n: 4,
    name: "Poster",
    blurb: "Loud and graphic: a bold travel poster with hard edges, huge type and price stickers.",
  },
  {
    n: 5,
    name: "Glass",
    blurb: "Calm and premium: frosted glass over an Ionian dusk, with a serif voice and one slider for your budget.",
  },
] as const;

export type DesignNumber = (typeof designs)[number]["n"];
