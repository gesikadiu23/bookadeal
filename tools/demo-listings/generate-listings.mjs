// Builds listings.json for Create-DemoListings.ps1: the 100 hand-written listings (handwritten.json) plus
// 400 generated ones, 100 hosts in all, a set of photos for every listing (photos.json), a map pin near its
// area (places.json), its room types and, for about half, weekend prices.
//
// Everything is fictional: real Albanian places, made-up properties, hosts and names. Photos are free
// Unsplash stock shots, not pictures of these places. The output is the same on every run (seeded random).
//
//   node generate-listings.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(here, name), "utf8"));
const handwritten = read("handwritten.json");
const pools = read("photos.json");
delete pools._note;

const GENERATED = 400;
const PER_HOST = 5;

// ---------- Seeded random ----------
let seed = 20261203;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (min, max) => min + random() * (max - min);
const int = (min, max) => Math.floor(between(min, max + 1));
const chance = (p) => random() < p;
const pick = (list) => list[Math.floor(random() * list.length)];
function weighted(weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  let r = random() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [key, w] of entries) if ((r -= w) < 0) return key;
  return entries[entries.length - 1][0];
}
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- Places ----------
// setting drives names, photos, facilities and blurbs: beach, city, historic, mountain, lake, village, lagoon.
// note finishes "A guesthouse ..." and must read well after a noun.
const A = (area, setting, tags, km, note, short) => ({ area, setting, tags, km, note, short: short ?? area });
const TYPE_MIX = {
  capital:  { Hotel: 34, Apartment: 36, GuestHouse: 9, Hostel: 9, Villa: 6, Resort: 6 },
  coast:    { Hotel: 30, Apartment: 30, Villa: 15, GuestHouse: 12, Resort: 10, Hostel: 3 },
  historic: { Hotel: 30, GuestHouse: 36, Apartment: 20, Hostel: 7, Villa: 7 },
  mountain: { GuestHouse: 58, Villa: 16, Hostel: 10, Resort: 10, Hotel: 6 },
  town:     { Hotel: 30, GuestHouse: 34, Apartment: 16, Villa: 15, Resort: 5 },
};
const cities = [
  { city: "Tirana", count: 58, mix: "capital", price: 1.05, areas: [
    A("Blloku", "city", ["City"], [0.8, 1.4], "in Blloku, the café and nightlife quarter"),
    A("Skanderbeg Square", "city", ["City", "Historic"], [0.1, 0.5], "a few minutes from Skanderbeg Square and the National Museum", "Skanderbeg"),
    A("Pazari i Ri", "city", ["City"], [0.4, 0.9], "beside the fruit stalls and taverns of the New Bazaar", "New Bazaar"),
    A("Komuna e Parisit", "city", ["City"], [1.8, 2.6], "in the leafy Komuna e Parisit district", "Paris Commune"),
    A("Grand Park", "city", ["City", "Nature"], [2.0, 3.2], "a short walk from the Grand Park and its lake"),
    A("Myslym Shyri", "city", ["City"], [0.6, 1.0], "on Myslym Shyri street, lined with bakeries and shops"),
    A("Rruga e Kavajës", "city", ["City"], [1.0, 2.0], "on Rruga e Kavajës, a straight walk to the centre", "Kavaja Street"),
    A("Tirana e Re", "city", ["City"], [1.2, 1.8], "in Tirana e Re, near the Pyramid and Blloku", "New Tirana"),
    A("Dajti", "mountain", ["Mountain", "Nature"], [6, 12], "on the slopes of Mount Dajti, above the city lights"),
    A("Petrelë", "village", ["Village", "Historic", "Nature"], [14, 18], "below Petrelë Castle, in the hills south-east of the city"),
  ]},
  { city: "Durrës", count: 34, mix: "coast", price: 0.95, sea: "Adriatic", areas: [
    A("Plazh", "beach", ["Beach"], [3, 6], "on the long sandy strip of Plazh"),
    A("Old Town", "historic", ["Historic", "City"], [0.2, 0.6], "near the Roman amphitheatre and the Venetian tower", "Amphitheatre"),
    A("Currila", "beach", ["Beach", "Nature"], [1.5, 2.5], "on the green Currila hill above the bay"),
    A("Shkëmbi i Kavajës", "beach", ["Beach"], [8, 11], "by the rocky point of Shkëmbi i Kavajës", "Kavaja Rock"),
    A("Promenade", "beach", ["Beach", "City"], [0.6, 1.6], "on the seafront promenade, close to the port", "Durrës"),
    A("Golem", "beach", ["Beach", "Water activities"], [10, 13], "in Golem, among the pines behind the beach"),
  ]},
  { city: "Sarandë", count: 38, mix: "coast", price: 1.05, sea: "Ionian", areas: [
    A("Promenade", "beach", ["Beach", "City"], [0.3, 1.0], "on the palm-lined promenade", "Sarandë"),
    A("Lëkurësi", "historic", ["Historic", "Nature"], [2.2, 3.0], "on the hill below Lëkurësi Castle, with sunset views towards Corfu"),
    A("Ftelia bay", "beach", ["Beach", "Water activities"], [3, 4.5], "above Ftelia bay, south of town", "Ftelia"),
    A("Hill streets", "beach", ["Beach"], [0.8, 1.8], "up the stepped streets above the bay", "Sarandë"),
    A("Rruga Butrinti", "beach", ["Beach", "City"], [1, 2], "on the Butrint road at the edge of town", "Butrint Road"),
    A("Pasqyra", "beach", ["Beach", "Water activities"], [5, 7], "near the clear-water coves of Pasqyra"),
    A("Centre", "city", ["City", "Historic"], [0.1, 0.5], "in the centre, by the ruins of the ancient synagogue", "Onchesmus"),
  ]},
  { city: "Vlorë", count: 30, mix: "coast", price: 1.0, sea: "Ionian", areas: [
    A("Lungomare", "beach", ["Beach", "City"], [1.0, 2.5], "on the Lungomare, Vlorë's seafront boulevard"),
    A("Uji i Ftohtë", "beach", ["Beach"], [4, 6], "at Uji i Ftohtë, where the pebble coves begin", "Cold Water"),
    A("Radhimë", "beach", ["Beach", "Nature"], [8, 10], "in Radhimë, facing the Karaburun peninsula"),
    A("Orikum", "beach", ["Beach", "Water activities"], [15, 18], "in Orikum, near the marina and the ruins of ancient Oricum"),
    A("Zvërnec", "lagoon", ["Nature", "Historic", "Water activities"], [9, 12], "near Zvërnec monastery and the Narta lagoon"),
    A("Skelë", "city", ["City", "Beach"], [2, 3], "in Skelë, by the old harbour"),
    A("Kuzum Baba", "historic", ["Historic", "City"], [0.6, 1.2], "below Kuzum Baba hill and its tekke"),
  ]},
  { city: "Ksamil", count: 22, mix: "coast", price: 1.2, sea: "Ionian", areas: [
    A("Seafront", "beach", ["Beach", "Water activities"], [0.2, 0.8], "facing the four little islands off Ksamil", "Ksamil"),
    A("Village centre", "beach", ["Beach"], [0.2, 0.6], "in the village centre, a few minutes from the beaches", "Ksamil"),
    A("Butrint road", "historic", ["Beach", "Historic"], [1.5, 2.6], "on the road to Butrint National Park", "Butrint"),
    A("Lake Butrint shore", "lake", ["Nature", "Water activities"], [1, 2], "on the mussel-farm shore of Lake Butrint", "Butrint Lake"),
    A("South coves", "beach", ["Beach", "Water activities"], [1.2, 2.0], "above the quiet southern coves", "Ksamil"),
  ]},
  { city: "Himarë", count: 18, mix: "coast", price: 1.15, sea: "Ionian", areas: [
    A("Spile", "beach", ["Beach"], [0.2, 0.8], "steps from Spile beach and its seafront"),
    A("Old Town", "historic", ["Historic", "Beach"], [1.8, 2.6], "inside the old castle quarter on the hill", "Himarë Castle"),
    A("Livadhi", "beach", ["Beach", "Nature"], [1.5, 2.5], "above Livadhi beach and its olive groves"),
    A("Potami", "beach", ["Beach"], [0.6, 1.2], "near Potami beach, at the south end of town"),
    A("Llamani", "beach", ["Beach"], [1.5, 2.0], "by the little bay of Llamani"),
    A("Qeparo", "village", ["Village", "Historic", "Beach"], [8, 11], "in Qeparo, between the old hill village and the sea"),
  ]},
  { city: "Dhërmi", count: 18, mix: "coast", price: 1.3, sea: "Ionian", areas: [
    A("Dhërmi beach", "beach", ["Beach", "Water activities"], [0.2, 0.8], "on Dhërmi beach, under the cliffs", "Dhërmi"),
    A("Old village", "village", ["Village", "Historic"], [0.8, 1.5], "in the white stone lanes of upper Dhërmi", "Upper Dhërmi"),
    A("Drymades", "beach", ["Beach", "Nature"], [1.2, 2.0], "behind Drymades beach, in the pines"),
    A("Jalë", "beach", ["Beach", "Water activities"], [4, 6], "near the small bay of Jalë"),
    A("Vuno", "village", ["Village", "Beach"], [3, 5], "in hillside Vuno, between olive terraces and the sea"),
    A("Palasë", "beach", ["Beach", "Nature"], [3.5, 5], "above the wide bay of Palasë"),
    A("Llogara", "mountain", ["Mountain", "Nature"], [9, 11], "in the pine forest of the Llogara pass"),
  ]},
  { city: "Borsh", count: 6, mix: "coast", price: 1.0, sea: "Ionian", areas: [
    A("Beachfront", "beach", ["Beach", "Water activities"], [0.1, 0.5], "on Borsh's long pebble beach", "Borsh"),
    A("Olive groves", "village", ["Beach", "Nature", "Village"], [0.8, 1.6], "among the olive groves behind Borsh beach", "Borsh"),
    A("Old Borsh", "village", ["Village", "Historic"], [2, 3], "below the ruined castle of Old Borsh"),
    A("Lukovë", "village", ["Village", "Beach"], [6, 8], "in Lukovë, on the terraces above Bunec beach"),
  ]},
  { city: "Berat", count: 20, mix: "historic", price: 0.9, areas: [
    A("Mangalem", "historic", ["Historic", "City"], [0.3, 0.6], "in Mangalem, the quarter of a thousand windows"),
    A("Gorica", "historic", ["Historic"], [0.4, 0.9], "in Gorica, across the Osum from Mangalem"),
    A("Kala", "historic", ["Historic"], [0.9, 1.4], "inside the lived-in walls of Berat Castle", "Citadel"),
    A("Boulevard", "city", ["City"], [0.3, 0.8], "on the riverside boulevard near the King Mosque", "Osum"),
    A("Uznova", "village", ["Village", "Nature"], [3, 6], "south of town, among the vineyards of Uznova"),
  ]},
  { city: "Gjirokastër", count: 18, mix: "historic", price: 0.9, areas: [
    A("Old Bazaar", "historic", ["Historic"], [0.1, 0.4], "in the stone-paved Old Bazaar", "Bazaar"),
    A("Palorto", "historic", ["Historic"], [0.4, 0.8], "in Palorto, among the tall slate-roofed tower houses"),
    A("Varosh", "historic", ["Historic"], [0.6, 1.0], "in the quiet Varosh quarter"),
    A("New town", "city", ["City"], [1.2, 2.0], "in the newer town below the castle hill", "Gjirokastër"),
    A("Viroi", "lake", ["Nature", "Water activities"], [2.8, 3.4], "by the spring-fed lake of Viroi"),
  ]},
  { city: "Shkodër", count: 16, mix: "historic", price: 0.85, areas: [
    A("Pedonalja", "city", ["City", "Historic"], [0.1, 0.5], "on Kolë Idromeno, the pedestrian street", "Idromeno"),
    A("Rozafa", "historic", ["Historic"], [2, 2.6], "at the foot of Rozafa Castle"),
    A("Shirokë", "lake", ["Nature", "Water activities"], [4, 5.5], "in Shirokë, on the shore of Lake Shkodër"),
    A("Zogaj", "lake", ["Nature", "Village", "Water activities"], [8, 10], "in the fishing village of Zogaj"),
    A("Gjuhadol", "city", ["City", "Historic"], [0.4, 0.8], "in the old Gjuhadol neighbourhood"),
  ]},
  { city: "Theth", count: 10, mix: "mountain", price: 0.85, areas: [
    A("Village centre", "mountain", ["Mountain", "Village"], [0.1, 0.6], "in the meadows below Theth's little church", "Theth"),
    A("Okol", "mountain", ["Mountain", "Nature"], [2, 3], "in Okol, at the start of the trail over the Valbona pass"),
    A("Grunas", "mountain", ["Mountain", "Nature", "Water activities"], [1.2, 2], "near the Grunas waterfall"),
    A("Ndërlysaj", "mountain", ["Mountain", "Nature", "Water activities"], [4, 6], "near the blue pools of Ndërlysaj"),
  ]},
  { city: "Valbonë", count: 7, mix: "mountain", price: 0.85, areas: [
    A("Rragam", "mountain", ["Mountain", "Nature", "Village"], [2, 3], "in Rragam, at the head of the valley"),
    A("Valbonë village", "mountain", ["Mountain", "Nature"], [0.2, 1.2], "beside the Valbona river", "Valbona"),
    A("Dragobi", "mountain", ["Mountain", "Village"], [4, 6], "in Dragobi, lower down the valley"),
  ]},
  { city: "Koman", count: 3, mix: "mountain", price: 0.85, areas: [
    A("Dam", "lake", ["Nature", "Water activities"], [0.2, 0.8], "above the Koman ferry landing", "Koman"),
    A("Lake shore", "lake", ["Nature", "Water activities"], [2, 4], "on the fjord-like shore of Lake Koman", "Koman"),
  ]},
  { city: "Korçë", count: 15, mix: "historic", price: 0.85, areas: [
    A("Old Bazaar", "historic", ["Historic", "City"], [0.2, 0.5], "in the restored Old Bazaar", "Korçë Bazaar"),
    A("Pedonalja", "city", ["City"], [0.2, 0.6], "on the pedestrian boulevard by the cathedral", "Korçë"),
    A("Mborje", "village", ["Village", "Historic"], [2, 3], "in Mborje, by its fourteenth-century church"),
    A("Voskopojë", "mountain", ["Village", "Mountain", "Historic"], [19, 22], "in Voskopojë, among old churches and beech woods"),
    A("Dardhë", "mountain", ["Mountain", "Village"], [19, 21], "in the stone mountain village of Dardhë"),
  ]},
  { city: "Pogradec", count: 11, mix: "town", price: 0.9, areas: [
    A("Lakefront", "lake", ["Nature", "Water activities"], [0.2, 0.8], "on the promenade along Lake Ohrid", "Pogradec"),
    A("Tushemisht", "lake", ["Nature", "Water activities"], [3.5, 5], "in Tushemisht, at the water's edge"),
    A("Drilon", "lake", ["Nature"], [4.5, 6], "near the springs and willows of Drilon"),
    A("Lin", "village", ["Village", "Historic", "Nature"], [16, 19], "on the little peninsula of Lin"),
  ]},
  { city: "Përmet", count: 6, mix: "town", price: 0.8, areas: [
    A("Centre", "city", ["City", "Nature"], [0.2, 0.6], "in the town of roses, by the Vjosa", "Përmet"),
    A("Bënja", "mountain", ["Nature", "Water activities"], [12, 14], "near the Bënja thermal pools and the Kadiut bridge"),
    A("Leusë", "village", ["Village", "Historic"], [1.5, 2.5], "in the village of Leusë, above the town"),
    A("Vjosa riverside", "lake", ["Nature", "Water activities"], [1, 3], "on the banks of the wild Vjosa river", "Vjosa"),
  ]},
  { city: "Krujë", count: 6, mix: "historic", price: 0.85, areas: [
    A("Castle", "historic", ["Historic", "Mountain"], [0.3, 0.6], "inside the castle walls of Krujë", "Krujë Castle"),
    A("Old Bazaar", "historic", ["Historic"], [0.1, 0.4], "in Krujë's covered Old Bazaar", "Krujë Bazaar"),
    A("Sari Salltik", "mountain", ["Mountain", "Nature"], [2.3, 3], "on the mountain road up to Sari Salltik"),
  ]},
  { city: "Shëngjin", count: 10, mix: "coast", price: 0.9, sea: "Adriatic", areas: [
    A("Beach", "beach", ["Beach"], [0.3, 1.2], "on Shëngjin's long beach", "Shëngjin"),
    A("Rana e Hedhun", "beach", ["Beach", "Nature"], [2, 3], "by the great sand dune of Rana e Hedhun", "Dune"),
    A("Harbour", "beach", ["Beach", "City"], [0.4, 0.8], "near the fishing harbour", "Shëngjin"),
    A("Kune-Vain", "lagoon", ["Nature", "Water activities"], [5, 7], "next to the Kune-Vain lagoons"),
    A("Hill", "beach", ["Beach"], [1, 2], "on the hill above the bay", "Shëngjin"),
  ]},
  { city: "Velipojë", count: 7, mix: "coast", price: 0.85, sea: "Adriatic", areas: [
    A("Beachfront", "beach", ["Beach"], [0.2, 0.8], "on Velipojë's wide sandy beach", "Velipoja"),
    A("Viluni lagoon", "lagoon", ["Nature", "Water activities"], [3, 5], "near the Viluni lagoon", "Viluni"),
    A("Buna delta", "lagoon", ["Beach", "Nature"], [4, 6], "near the mouth of the Buna river", "Buna"),
  ]},
  { city: "Elbasan", count: 6, mix: "historic", price: 0.8, areas: [
    A("Castle", "historic", ["Historic", "City"], [0.1, 0.4], "inside the walls of Elbasan's castle", "Elbasan Castle"),
    A("Centre", "city", ["City"], [0.4, 1], "on the main boulevard", "Elbasan"),
    A("Llixha", "mountain", ["Nature"], [10, 13], "by the thermal springs of Llixha"),
  ]},
  { city: "Fier", count: 4, mix: "town", price: 0.8, areas: [
    A("Apollonia", "historic", ["Historic", "Village", "Nature"], [10, 12], "near the ancient city of Apollonia"),
    A("Centre", "city", ["City"], [0.2, 0.8], "in the centre of Fier", "Fier"),
    A("Seman", "beach", ["Beach", "Nature"], [18, 20], "by Seman beach and its pine forest"),
  ]},
  { city: "Divjakë", count: 5, mix: "town", price: 0.85, sea: "Adriatic", areas: [
    A("Karavasta", "lagoon", ["Nature", "Water activities"], [6, 9], "by the Karavasta lagoon, home to Dalmatian pelicans"),
    A("Pine forest", "lagoon", ["Nature", "Beach"], [8, 10], "in the Divjaka pine forest behind the beach", "Divjaka Pines"),
    A("Centre", "village", ["Village", "Nature"], [0.2, 0.8], "in the small town of Divjakë", "Divjaka"),
  ]},
  { city: "Lezhë", count: 6, mix: "town", price: 0.8, sea: "Adriatic", areas: [
    A("Centre", "city", ["City", "Historic"], [0.2, 0.6], "near the Skanderbeg memorial", "Lezha"),
    A("Castle hill", "historic", ["Historic"], [0.8, 1.4], "below Lezhë castle", "Lezha Castle"),
    A("Tale", "beach", ["Beach"], [9, 12], "near the quiet beach of Tale"),
  ]},
  { city: "Bogë", count: 5, mix: "mountain", price: 0.85, areas: [
    A("Village", "mountain", ["Mountain", "Village"], [0.2, 1], "in Bogë, under the peaks of the Albanian Alps", "Boga"),
    A("Qafa e Thorës", "mountain", ["Mountain", "Nature"], [5, 7], "on the road over the Thore pass to Theth", "Thore Pass"),
  ]},
  { city: "Kukës", count: 4, mix: "town", price: 0.75, areas: [
    A("Lakeside", "lake", ["Nature", "Water activities"], [0.5, 1.5], "on the shore of Lake Fierza", "Fierza"),
    A("Gjallica", "mountain", ["Mountain", "Nature"], [8, 12], "at the foot of Mount Gjallica"),
    A("Centre", "city", ["City"], [0.1, 0.5], "in the centre of Kukës", "Kukës"),
  ]},
  { city: "Delvinë", count: 4, mix: "town", price: 0.8, areas: [
    A("Blue Eye", "lake", ["Nature", "Water activities"], [10, 13], "near the Blue Eye spring", "Blue Eye"),
    A("Old town", "historic", ["Historic", "Village"], [0.3, 0.8], "in the old quarter of Delvinë", "Delvina"),
  ]},
  { city: "Tepelenë", count: 3, mix: "town", price: 0.75, areas: [
    A("Castle", "historic", ["Historic"], [0.2, 0.5], "near the castle of Ali Pasha", "Tepelena"),
    A("Bënçë", "village", ["Nature", "Water activities", "Village"], [6, 9], "in Bënçë, by the green Bënça river"),
  ]},
  { city: "Kavajë", count: 10, mix: "coast", price: 0.85, sea: "Adriatic", areas: [
    A("Qerret", "beach", ["Beach"], [9, 12], "on Qerret beach, south of Golem"),
    A("Karpen", "beach", ["Beach"], [10, 12], "on the cliffs of Karpen"),
    A("Centre", "city", ["City"], [0.2, 0.6], "in the centre of Kavajë", "Kavaja"),
  ]},
];
if (cities.reduce((s, c) => s + c.count, 0) !== GENERATED) throw new Error("City counts must add up to " + GENERATED);

// ---------- Names ----------
const DESCRIPTORS = {
  beach: ["Saltwind", "Azure", "Seashell", "Driftwood", "Pebble", "Sea Breeze", "Coral", "Tide", "Bay Light", "Sunset", "Lighthouse",
    "Cove", "Anchor", "Blue Door", "White Sail", "Sea Glass", "Seafoam", "Wave", "Lemon Tree", "Fig Tree", "Bougainvillea",
    "Cypress", "Olive", "Pine Shade", "Sunrise", "Sandbar", "Shell Bay", "Blue Shutter", "Harbour Light", "Starfish"],
  city: ["Boulevard", "Linden", "Courtyard", "Clock Tower", "Corner House", "Park View", "Plane Tree", "Atelier", "Mosaic", "Arcade",
    "Skyline", "Garden", "Gallery", "Copper", "Velvet", "Pomegranate", "Mulberry", "Rooftop", "Brick Lane", "Little Square"],
  historic: ["Stone", "Slate Roof", "Citadel", "Castle View", "Tower", "Arch", "Cobblestone", "Old Bazaar", "Fresco", "Hearth",
    "Lantern", "Iron Gate", "Old Well", "Carved Door", "Silver Roof", "Vine Arbour", "Courtyard", "Wooden Balcony"],
  mountain: ["Alpine", "Pine", "Beech", "Spring", "Meadow", "Ridge", "Eagle", "Snowmelt", "Waterfall", "Fir", "Highland",
    "Shepherd's", "Wildflower", "Edelweiss", "Larch", "Summit", "Brook", "Stone Bridge", "Hay Meadow"],
  lake: ["Lakeside", "Reed", "Trout", "Willow", "Mirror Lake", "Shore", "Heron", "Kingfisher", "Ripple", "Moonlit", "Lake Light",
    "Boathouse", "Waterlily"],
  village: ["Olive Press", "Vineyard", "Orchard", "Walnut", "Fig", "Quince", "Hayloft", "Stone Oven", "Beehive", "Honey", "Old Mill",
    "Granary", "Sage", "Thyme", "Cherry Tree", "Grapevine"],
  lagoon: ["Pelican", "Flamingo", "Reed", "Lagoon", "Saltmarsh", "Heron", "Pine", "Egret", "Tamarisk", "Dune"],
};
const NOUNS = {
  Hotel: ["Hotel", "Suites", "Boutique Hotel", "Hotel", "Rooms & Suites", "Residence Hotel"],
  Resort: ["Resort", "Bungalows", "Retreat", "Eco Resort", "Spa Resort"],
  Apartment: ["Apartments", "Studios", "Lofts", "Residence", "Flats", "Apartments"],
  Villa: ["Villa", "House", "Cottage", "Villa", "Retreat"],
  GuestHouse: ["Guesthouse", "Rooms", "Inn", "Lodge", "Homestay", "Guesthouse"],
  Hostel: ["Hostel", "Backpackers", "Bunkhouse", "Social Hostel"],
};
const EXTRA_NOUNS = {
  Villa: { mountain: ["Chalet"], beach: ["Beach House"], village: ["Stone House"], historic: ["Stone House"] },
  GuestHouse: { historic: ["Stone House"], village: ["Farmhouse"], mountain: ["Mountain Lodge"] },
  Hostel: { mountain: ["Mountain Hut"] },
};
const usedNames = new Set(handwritten.listings.map((l) => l.name.toLowerCase()));
function makeName(type, c, a) {
  const descriptors = [...DESCRIPTORS[a.setting]];
  if (c.sea && a.setting === "beach") descriptors.push(c.sea);
  const nouns = [...NOUNS[type], ...(EXTRA_NOUNS[type]?.[a.setting] ?? [])];
  for (let attempt = 0; attempt < 200; attempt++) {
    const d = pick(descriptors), n = pick(nouns);
    const pattern = weighted({ area: 40, plain: 30, after: 15, before: 15 });
    const name = pattern === "area" ? `${a.short} ${d} ${n}`
      : pattern === "plain" ? `${d} ${n}`
      : pattern === "after" ? `${d} ${n} ${c.city}`
      : `${c.city} ${d} ${n}`;
    if (!usedNames.has(name.toLowerCase())) { usedNames.add(name.toLowerCase()); return name; }
  }
  throw new Error(`Ran out of names for ${type} in ${c.city}`);
}

// ---------- Hosts ----------
const FIRST = ["Ardit", "Arben", "Bledar", "Dorian", "Endrit", "Florian", "Genci", "Ilirian", "Klodian", "Luan", "Marsel", "Nertil",
  "Olsi", "Petrit", "Redi", "Saimir", "Taulant", "Urim", "Vasil", "Xhulio", "Agron", "Bujar", "Edmond", "Fation", "Ervin", "Kujtim",
  "Lulzim", "Mentor", "Orges", "Rinor", "Valmir", "Ermal", "Alban", "Besart", "Ledio", "Dritero", "Andi", "Jurgen", "Klevis", "Erald",
  "Ana", "Blerta", "Dafina", "Elsa", "Fjona", "Greta", "Hana", "Ilda", "Jonila", "Kejsi", "Lediana", "Megi", "Nora", "Orjola",
  "Pranvera", "Rina", "Sara", "Teona", "Vjosa", "Xhensila", "Arta", "Brikena", "Dea", "Enkelejda", "Flutura", "Gerta", "Irena",
  "Joana", "Lira", "Mimoza", "Noemi", "Ornela", "Rudina", "Sindi", "Tea", "Uarda", "Vesa", "Zana", "Albana", "Erjona"];
const LAST = ["Hoxha", "Shehu", "Kola", "Marku", "Prifti", "Gjika", "Duka", "Basha", "Dibra", "Kraja", "Lika", "Malaj", "Nika",
  "Ndoja", "Pepa", "Sinani", "Topalli", "Vata", "Xhaferi", "Zeqiri", "Bajrami", "Cani", "Deda", "Elezi", "Gjoni", "Hysa", "Isufi",
  "Jaupi", "Laçi", "Mustafaj", "Nushi", "Osmani", "Pali", "Qerimi", "Rrustemi", "Sallaku", "Tahiri", "Ujka", "Zaimi", "Bregasi",
  "Cenaj", "Dhimitri", "Gega", "Haxhiu", "Kodra", "Lleshi", "Merkaj", "Ndreca", "Prenga", "Shkurti", "Tafa", "Ymeri", "Zhupa",
  "Allushi", "Bici", "Çoku", "Dushku", "Frroku", "Gurra", "Kapllani", "Lamaj", "Mehmeti", "Nezaj", "Pjetri", "Shllaku"];
const ascii = (s) => s.toLowerCase().replace(/ë/g, "e").replace(/ç/g, "c").replace(/[^a-z]/g, "");
const hosts = [...handwritten.hosts];
const usedEmails = new Set(hosts.map((h) => h.email));
const usedPeople = new Set(hosts.map((h) => h.fullName));
const firstNames = shuffle(FIRST);
for (let k = 0; hosts.length < (handwritten.listings.length + GENERATED) / PER_HOST; k++) {
  const first = firstNames[k % firstNames.length];
  const last = pick(LAST);
  const fullName = `${first} ${last}`;
  const email = `${ascii(first)}.${ascii(last)}@bookadeal.com`;
  if (usedPeople.has(fullName) || usedEmails.has(email)) continue;
  usedPeople.add(fullName); usedEmails.add(email);
  hosts.push({ fullName, email });
}

// ---------- Listing details ----------
const round = (price) => (price >= 100 ? Math.round(price / 5) * 5 : Math.round(price));
const coastal = (a) => a.setting === "beach" || (a.tags.includes("Beach") && a.setting !== "mountain");

function details(type, c, a) {
  let stars = 0, units, guests, bedrooms = 1, price;
  switch (type) {
    case "Hotel":
      stars = Number(weighted({ 2: 10, 3: 42, 4: 38, 5: 10 }));
      units = { 2: [8, 14], 3: [10, 26], 4: [16, 42], 5: [30, 80] }[stars];
      units = int(units[0], units[1]);
      guests = chance(0.3) ? 3 : 2;
      price = { 2: 45, 3: 62, 4: 90, 5: 145 }[stars];
      break;
    case "Resort":
      stars = Number(weighted({ 3: 30, 4: 50, 5: 20 }));
      units = int(8, 40); guests = int(2, 4);
      price = { 3: 85, 4: 120, 5: 175 }[stars];
      break;
    case "Apartment":
      bedrooms = Number(weighted({ 1: 50, 2: 35, 3: 15 }));
      units = chance(0.25) ? 1 : int(2, 10); guests = bedrooms * 2 + (chance(0.4) ? 1 : 0);
      price = { 1: 52, 2: 72, 3: 98 }[bedrooms];
      break;
    case "Villa":
      bedrooms = Number(weighted({ 2: 25, 3: 35, 4: 25, 5: 15 }));
      units = chance(0.15) ? int(2, 4) : 1; guests = bedrooms * 2;
      price = { 2: 110, 3: 150, 4: 210, 5: 280 }[bedrooms];
      break;
    case "GuestHouse":
      units = int(3, 9); guests = chance(0.3) ? 3 : 2;
      price = 48;
      break;
    case "Hostel": {
      const dorm = chance(0.7);
      units = dorm ? int(8, 24) : int(6, 12); guests = dorm ? 1 : 2;
      price = dorm ? 18 : 34;
      break;
    }
  }
  price = round(price * c.price * (coastal(a) && type !== "Hostel" ? 1.08 : 1) * between(0.86, 1.16));
  return { stars, units, guests, bedrooms, price };
}

function tiers(type) {
  if (chance(0.08)) return { instant: 0, approval: int(12, 20) }; // deals only by approval
  const instant = { Hostel: int(4, 6), GuestHouse: int(6, 8), Apartment: int(8, 10), Villa: int(8, 10), Hotel: int(10, 15), Resort: int(10, 12) }[type];
  return { instant, approval: instant + int(8, 13) };
}

function facilities(type, c, a, d) {
  const f = new Set();
  const add = (name, p = 1) => { if (chance(p)) f.add(name); };
  add("Free WiFi", 0.96);
  add("Non-smoking rooms", 0.5);
  const sea = coastal(a) && a.km[0] < 3;
  switch (type) {
    case "Hotel":
      ["Air conditioning", "Private bathroom", "Double bed"].forEach((x) => add(x));
      add("Breakfast included", 0.75); add("Parking", 0.6); add("Family rooms", 0.4);
      add("Room service", d.stars >= 4 ? 0.8 : 0.15); add("Fitness center", d.stars >= 4 ? 0.6 : 0.05);
      add("Swimming pool", d.stars >= 4 && coastal(a) ? 0.6 : d.stars >= 4 ? 0.25 : 0.05);
      add("Jacuzzi", d.stars === 5 ? 0.7 : 0.05); add("Airport shuttle", c.city === "Tirana" ? 0.35 : 0.08);
      add("Balcony", sea ? 0.7 : 0.3); add("Sea view", sea ? 0.75 : 0);
      break;
    case "Resort":
      ["Swimming pool", "Breakfast included", "Air conditioning", "Parking", "Private bathroom", "Family rooms"].forEach((x) => add(x));
      add("Room service", 0.7); add("Fitness center", 0.4); add("Jacuzzi", 0.45); add("Double bed", 0.8); add("Sea view", coastal(a) ? 0.8 : 0);
      add("Airport shuttle", 0.2);
      break;
    case "Apartment":
      ["Kitchen", "Double bed"].forEach((x) => add(x));
      add("Air conditioning", a.setting === "mountain" ? 0.2 : 0.92); add("Balcony", 0.7); add("Parking", 0.4);
      add("Pet friendly", 0.2); add("Family rooms", d.bedrooms >= 2 ? 0.7 : 0); add("Private bathroom", 0.6); add("Sea view", sea ? 0.6 : 0);
      break;
    case "Villa":
      ["Kitchen", "Parking", "Double bed", "Family rooms"].forEach((x) => add(x));
      add("Private pool", coastal(a) ? 0.7 : a.setting === "mountain" ? 0.1 : 0.35);
      add("Air conditioning", a.setting === "mountain" ? 0.2 : 0.9); add("Balcony", 0.7); add("Pet friendly", 0.3);
      add("Jacuzzi", 0.15); add("Sea view", coastal(a) ? 0.7 : 0); add("Private bathroom", 0.8);
      break;
    case "GuestHouse":
      add("Breakfast included", 0.8); add("Private bathroom", 0.8); add("Parking", 0.6); add("Double bed", 0.85);
      add("Pet friendly", 0.25); add("Family rooms", 0.3); add("Air conditioning", a.setting === "mountain" ? 0.1 : 0.7);
      add("Balcony", 0.35); add("Sea view", sea ? 0.5 : 0); add("Kitchen", 0.15);
      break;
    case "Hostel":
      add("Kitchen", 0.7); add("Air conditioning", a.setting === "mountain" ? 0 : 0.55); add("Breakfast included", 0.3);
      add("Private bathroom", d.guests > 1 ? 0.5 : 0.05);
      break;
  }
  return [...f];
}

function tags(a) {
  const t = new Set(a.tags);
  if (a.setting === "beach" && chance(0.45)) t.add("Water activities");
  return [...t];
}

// ---------- Blurbs ----------
const OPENERS = {
  Hotel: [
    (x) => `A ${x.stars}-star hotel ${x.note}, with ${x.f1} and ${x.f2}.`,
    (x) => `${x.units} bright, quiet rooms ${x.note}. Expect ${x.f1} and ${x.f2}.`,
    (x) => `A family-run hotel ${x.note}, with ${x.f1}.`,
    (x) => `A modern ${x.stars}-star hotel ${x.note}. Rooms are calm and well kept; expect ${x.f1}.`,
  ],
  Resort: [
    (x) => `A ${x.stars}-star resort ${x.note}, with ${x.f1} and ${x.f2}.`,
    (x) => `Suites and bungalows set in gardens ${x.note}, with ${x.f1} and ${x.f2}.`,
    (x) => `A relaxed resort ${x.note}. Expect ${x.f1} and ${x.f2}.`,
  ],
  Apartment: [
    (x) => `${x.bedroomsWord} apartments ${x.note}, with ${x.f1}.`,
    (x) => `Light, simply furnished flats ${x.note}, with ${x.f1} and ${x.f2}.`,
    (x) => `Self-contained ${x.bedroomsLower} apartments ${x.note}. Expect ${x.f1} and ${x.f2}.`,
  ],
  Villa: [
    (x) => `A ${x.bedroomsLower} villa ${x.note}, with ${x.f1} and ${x.f2}.`,
    (x) => `A private house for up to ${x.guests} guests ${x.note}, with ${x.f1}.`,
    (x) => `A whole house to yourselves ${x.note}. Expect ${x.f1} and ${x.f2}.`,
  ],
  GuestHouse: [
    (x) => `A family guesthouse ${x.note}, with ${x.f1}.`,
    (x) => `${x.units} simple, spotless rooms ${x.note}. Expect ${x.f1} and ${x.f2}.`,
    (x) => `Rooms in a restored family house ${x.note}, with ${x.f1}.`,
    (x) => `A small guesthouse ${x.note}, run by a local family, with ${x.f1}.`,
  ],
  Hostel: [
    (x) => `A friendly hostel ${x.note}, with ${x.f1}.`,
    (x) => `Dorm beds and a few private rooms ${x.note}, with ${x.f1}.`,
    (x) => `A small, sociable hostel ${x.note}. Expect ${x.f1} and ${x.f2}.`,
  ],
};
// Noun phrases that read well after both "with" and "Expect".
const FEATURE_PHRASES = {
  "Private pool": ["a private pool", "its own pool and sun terrace"],
  "Swimming pool": ["an outdoor pool", "a pool deck and sunbeds"],
  "Sea view": ["sea views from most rooms", "balconies looking out over the bay"],
  "Breakfast included": ["a home-made breakfast", "a breakfast of local cheese, honey and figs"],
  Kitchen: ["a fully equipped kitchen", "a kitchen for longer stays"],
  Jacuzzi: ["a hot tub on the terrace"],
  "Fitness center": ["a small gym"],
  "Airport shuttle": ["airport transfers on request"],
  Parking: ["free parking"],
  "Pet friendly": ["a welcome for well-behaved dogs"],
  "Family rooms": ["family rooms that take a cot"],
  Balcony: ["a balcony for every room", "balconies for morning coffee"],
};
const SETTING_PHRASES = {
  beach: ["a short walk to the beach", "a sunny terrace near the sea"],
  city: ["cafés and restaurants on every corner", "the main sights within walking distance"],
  historic: ["the old town on the doorstep", "cobbled lanes all around"],
  mountain: ["trailheads right outside the door", "mountain views from every window"],
  lake: ["a garden running down to the water", "a lakeside garden"],
  village: ["a garden with fruit trees", "quiet country lanes all around"],
  lagoon: ["walks along the lagoon", "birdwatching on the doorstep"],
};
const CLOSERS = {
  beach: ["Sunbeds and umbrellas are free for guests in season.", "Boat trips to hidden coves leave from the beach.",
    "Ask about kayak hire and snorkelling gear.", "Seafood tavernas line the bay."],
  city: ["Buses, shops and the main squares are a short walk away.", "Ask for the hosts' list of favourite restaurants.",
    "Good for weekends and work trips alike."],
  historic: ["Ask for a walking map of the old quarter.", "Museums and craft shops are a short walk away.",
    "Evenings are best on the old streets, once the day-trippers leave."],
  mountain: ["Hosts can arrange guides and packed lunches.", "Dinner is cooked on a wood stove.", "Evenings are quiet, under skies full of stars."],
  lake: ["Kayaks and bikes are free to borrow.", "Fresh fish is on the menu most nights.", "Sunsets over the water are the highlight."],
  village: ["Dinner is cooked with vegetables from the garden.", "Try the home-made raki and wine.", "A good base for slow days and long walks."],
  lagoon: ["Bikes are free for the forest and lagoon trails.", "Bring binoculars: pelicans and flamingos feed nearby.", "Quiet, green and a short ride from the beach."],
};
const WORDS = ["", "One", "Two", "Three", "Four", "Five"];
function blurb(type, a, d, facilityList) {
  const phrases = shuffle([
    ...facilityList.flatMap((f) => (FEATURE_PHRASES[f] ? [pick(FEATURE_PHRASES[f])] : [])),
    pick(SETTING_PHRASES[a.setting]),
  ]);
  const [f1, f2 = pick(SETTING_PHRASES[a.setting])] = phrases;
  const opener = pick(OPENERS[type])({
    note: a.note, stars: d.stars, units: d.units, guests: d.guests, f1, f2: f2 === f1 ? "a warm welcome" : f2,
    bedroomsWord: `${WORDS[d.bedrooms]}-bedroom`, bedroomsLower: `${WORDS[d.bedrooms].toLowerCase()}-bedroom`,
  });
  return `${opener.charAt(0).toUpperCase()}${opener.slice(1)} ${pick(CLOSERS[a.setting])}`;
}

// ---------- Photos ----------
// Cover: the first category with unused shots, else the least used shot of those categories. Then 4-5 inside shots.
const uses = new Map();
const useCount = (id) => uses.get(id) ?? 0;
function take(categories, exclude) {
  const candidates = categories.flatMap((cat) => pools[cat]).filter((id) => !exclude.has(id));
  const least = Math.min(...candidates.map(useCount));
  const id = pick(candidates.filter((x) => useCount(x) === least));
  uses.set(id, least + 1);
  exclude.add(id);
  return id;
}
const COVERS = {
  Hotel: { beach: ["mediterranean", "exterior"], city: ["exterior"], historic: ["stone", "exterior"], mountain: ["cabin"], lake: ["exterior", "mediterranean"], village: ["stone"], lagoon: ["exterior", "mediterranean"] },
  Resort: { beach: ["pool", "mediterranean"], mountain: ["cabin", "pool"], default: ["pool"] },
  Villa: { beach: ["villa"], historic: ["stone"], village: ["stone", "villa"], mountain: ["cabin"], lake: ["villa", "cabin"], default: ["villa"] },
  GuestHouse: { beach: ["mediterranean", "stone"], historic: ["stone"], village: ["stone"], mountain: ["cabin"], lake: ["cabin", "stone"], lagoon: ["cabin", "stone"], city: ["stone", "exterior"] },
  Apartment: { beach: ["mediterranean", "apartment"], default: ["apartment"] },
  Hostel: { default: ["hostel"] },
};
const INSIDE = {
  Hotel: ["room", "room", "bathroom", "room"],
  Resort: ["pool", "room", "room", "bathroom"],
  Apartment: ["apartment", "apartment", "room", "bathroom"],
  Villa: ["apartment", "room", "room", "bathroom"],
  GuestHouse: ["room", "room", "bathroom"],
  Hostel: ["hostel", "hostel", "room", "bathroom"],
};
function photos(type, setting, facilityList) {
  const chosen = new Set();
  const coverCats = COVERS[type][setting] ?? COVERS[type].default ?? ["exterior"];
  const list = [take(coverCats, chosen)];
  if (type !== "Apartment" && type !== "Hostel") list.push(take(coverCats, chosen)); // a second outside shot
  if ((facilityList.includes("Private pool") || facilityList.includes("Swimming pool")) && type !== "Resort") list.push(take(["pool"], chosen));
  // Only 33 bathroom shots: show one on some listings and a room on the rest, so they do not repeat everywhere.
  for (const cat of INSIDE[type]) list.push(take([cat === "bathroom" && !chance(0.4) ? "room" : cat], chosen));
  return list;
}
function settingFromTags(t) {
  if (t.includes("Mountain")) return "mountain";
  if (t.includes("Beach")) return "beach";
  if (t.includes("Historic")) return "historic";
  if (t.includes("City")) return "city";
  if (t.includes("Village")) return "village";
  return "lake";
}

// ---------- Build ----------
const listings = handwritten.listings.map((l) => ({ ...l, photos: photos(l.type, settingFromTags(l.tags), l.facilities) }));
for (const c of cities) {
  for (let n = 0; n < c.count; n++) {
    const a = n < c.areas.length ? c.areas[n] : pick(c.areas); // every area once, then at random
    let type = weighted(TYPE_MIX[c.mix]);
    if (a.setting === "mountain" && (type === "Apartment" || type === "Hotel") && chance(0.7)) type = "GuestHouse";
    const d = details(type, c, a);
    const f = facilities(type, c, a, d);
    const listing = {
      name: makeName(type, c, a), type, city: c.city, area: a.area, km: Math.round(between(a.km[0], a.km[1]) * 10) / 10,
      stars: d.stars, units: d.units, guests: d.guests, bedrooms: d.bedrooms, price: d.price, ...tiers(type),
      tags: tags(a), facilities: f, blurb: blurb(type, a, d, f),
    };
    listing.photos = photos(type, a.setting, f);
    listings.push(listing);
  }
}
if (hosts.length * PER_HOST !== listings.length) throw new Error(`${hosts.length} hosts for ${listings.length} listings`);

// ---------- Map pins and weekend prices ----------
// These use their own random stream per listing, seeded by its name, so adding them changed nothing above:
// the listings already on a site are matched by name.
const places = read("places.json");
function streamFor(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  let s = h | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const round6 = (n) => Math.round(n * 1e6) / 1e6;
/** A point within the area's spread. On the coast or a lake, only on the land side of the area's point. */
function pinFor(l, rnd) {
  const area = places.areas[`${l.city}|${l.area}`];
  if (!area) throw new Error(`No coordinates for "${l.city}|${l.area}": add it to places.json`);
  const land = area.land ?? places.cities[l.city]?.land ?? null;
  const km = area.spread * Math.sqrt(rnd()); // even over the disc
  const bearing = ((land === null ? rnd() * 360 : land - 70 + rnd() * 140) * Math.PI) / 180;
  const [lat, lng] = area.at;
  return [round6(lat + (km * Math.cos(bearing)) / 110.574), round6(lng + (km * Math.sin(bearing)) / (111.32 * Math.cos((lat * Math.PI) / 180)))];
}
/** Friday and Saturday nights cost 10–30% more at about half the places, more often by the sea and in cities. */
function weekendFor(l, rnd) {
  const odds = l.tags.includes("Beach") ? 0.6 : l.tags.includes("City") ? 0.5 : 0.35;
  if (rnd() >= odds) return null;
  return Math.max(l.price + 5, Math.round((l.price * (1.1 + rnd() * 0.2)) / 5) * 5);
}

// ---------- Room types ----------
// The listing's own room (units, guests, bedrooms, price) comes first, named like the site names a first room
// type (Catalog.DefaultRoomName), so listings already on a site match it. Bigger hotels, resorts and guesthouses,
// hostels and some apartment blocks get one or two more kinds of room.
function defaultRoomName(type, guests, bedrooms) {
  if (type === "Villa") return "Whole villa";
  if (type === "Apartment") return bedrooms <= 0 ? "Studio" : bedrooms === 1 ? "One-bedroom apartment" : bedrooms === 2 ? "Two-bedroom apartment" : bedrooms === 3 ? "Three-bedroom apartment" : `${bedrooms}-bedroom apartment`;
  if (type === "Hostel") return guests <= 1 ? "Bed in a shared dorm" : "Private room";
  return guests <= 1 ? "Single room" : guests === 2 ? "Double room" : guests === 3 ? "Triple room" : "Family room";
}
const round5 = (n) => Math.max(5, Math.round(n / 5) * 5);
function roomsFor(l, rnd) {
  const ratio = l.weekend ? l.weekend / l.price : null;
  const room = (name, units, guests, bedrooms, price, description = "") => ({
    name, description, units, guests, bedrooms, price, weekend: ratio ? round5(price * ratio) : null,
  });
  const rooms = [room(defaultRoomName(l.type, l.guests, l.bedrooms), l.units, l.guests, l.bedrooms, l.price)];
  const add = (r) => { if (!rooms.some((x) => x.name === r.name)) rooms.push(r); };
  const between2 = (a, b) => a + rnd() * (b - a);
  if ((l.type === "Hotel" || l.type === "Resort") && l.units >= 6) {
    const better = l.tags.includes("Beach") && l.facilities.includes("Sea view") ? "Sea-view double"
      : l.stars >= 4 ? "Deluxe double with balcony" : "Superior double";
    add(room(better, Math.max(2, Math.round(l.units / 3)), 2, 1, round5(l.price * between2(1.25, 1.45)), "More space, a seating area and the better views."));
    if (l.guests < 4 && (l.facilities.includes("Family rooms") || rnd() < 0.4))
      add(room("Family room", 2, 4, rnd() < 0.5 ? 1 : 2, round5(l.price * between2(1.55, 1.8)), "Room for four, with a sofa bed or a second bedroom."));
    if (l.type === "Resort" && rnd() < 0.35)
      add(room("Garden bungalow", 2, 3, 1, round5(l.price * between2(1.6, 1.9)), "A bungalow of your own with a small terrace."));
  } else if (l.type === "GuestHouse" && l.units >= 4 && l.guests < 4 && rnd() < 0.5) {
    add(room("Family room", 1 + Math.floor(rnd() * 2), 4, 1, round5(l.price * between2(1.4, 1.6)), "Room for four under one roof."));
  } else if (l.type === "Hostel" && l.guests <= 1) {
    add(room("Private double", 2, 2, 1, round5(l.price * between2(2.2, 2.6)), "Your own room with a double bed."));
  } else if (l.type === "Apartment" && l.units >= 3 && rnd() < 0.45) {
    const beds = Math.min(4, l.bedrooms + 1);
    add(room(defaultRoomName("Apartment", l.guests + 2, beds), Math.max(1, Math.round(l.units / 3)), l.guests + 2, beds, round5(l.price * between2(1.4, 1.6))));
  }
  return rooms;
}

for (const l of listings) {
  const rnd = streamFor(l.name);
  [l.lat, l.lng] = pinFor(l, rnd);
  l.weekend = weekendFor(l, rnd);
  l.rooms = roomsFor(l, rnd);
}

writeFileSync(join(here, "listings.json"), JSON.stringify({
  _note: "Generated by generate-listings.mjs; edit handwritten.json, places.json or the generator, not this file. Fictional demo data: real places, made-up properties and hosts; photos are Unsplash stock shots (images.unsplash.com/photo-<id>); lat/lng are invented spots near real places (OpenStreetMap data); rooms are the room types (the first is the listing's own units/guests/bedrooms/price); weekend is the Friday and Saturday price, or null. Listing N belongs to host floor(N/5).",
  hosts, listings,
}, null, 1) + "\n");

// ---------- Summary ----------
const count = (key) => listings.reduce((m, l) => ({ ...m, [l[key]]: (m[l[key]] ?? 0) + 1 }), {});
console.log(`${hosts.length} hosts, ${listings.length} listings in ${Object.keys(count("city")).length} places`);
console.log("types:", count("type"));
console.log("photos: ", [...uses.values()].reduce((s, v) => s + v, 0), "placed,", uses.size, "different shots; most reused:", Math.max(...uses.values()));
const covers = listings.map((l) => l.photos[0]);
console.log("cover shots used more than once:", covers.length - new Set(covers).size);
console.log("weekend prices:", listings.filter((l) => l.weekend !== null).length, "of", listings.length);
console.log("room types:", listings.reduce((n, l) => n + l.rooms.length, 0), "in all;", listings.filter((l) => l.rooms.length > 1).length, "listings have more than one");
