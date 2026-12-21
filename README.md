# bookadeal.com

A booking site where guests search **with a budget** and owners decide how far below their list price they will go.

- **Close to the budget**: the list price is within **5%** of the budget, either way (€95–€105 for €100). The guest pays the list price. **Cheaper stays are not shown** when searching with a budget: the guest is looking for what their budget gets. Without a budget, every stay is shown at its list price. (`PricingEngine.BudgetAllowancePercent`)
- **Instant deal (tier 1)**: the list price is above the budget, but the owner's *instant approval* discount covers it. This wins over the 5% allowance, so the guest pays their budget, not the slightly higher list price. The guest pays **their budget** and the booking is confirmed straight away (e.g. a €120 room that auto-approves €100 shows as "€20 off").
- **Special deal (tier 2)**: the list price is more than 5% over the budget, and the budget is between the instant floor and the owner's *manual approval* floor. The guest sees an **anonymous card** (type, area, stars, rating, facilities; no name or photos). If they are signed in, the search itself **sends their budget to every one of those owners**, who have **5 minutes** to **accept, decline or counter**. A yes **unlocks** the stay (name, photos, price) for the guest for **1 hour**; a counter unlocks once the guest takes it. Nobody is booked just for searching: the guest books an unlocked price, and the rest of that search's offers close.
- Below every floor: not shown.

**Room types**: a listing has one or more kinds of room (a double, a family room, a whole villa…), each with its own count, size, price and optional weekend price. Guests book a number of identical units of one room type; search shows each listing once, with its cheapest room close to the budget (or the best one the budget gets instantly). The two discount tiers are set once per listing and apply to every room type.

**Listings go live straight away** when a host creates them; admins can still pause or suspend them.

Tier percentages apply to **each night's price**: a room type's optional **weekend price** (Friday and Saturday nights) and the host's calendar prices carry through, calendar prices winning on their dates. Floors never leave the API in a guest-facing response.

**Maps**: hosts pin their property on a map when they list it (required). Guests see results on a map with price labels, can **search the area** they're looking at, and see each stay's location on its page. Hidden special deals only show an area of about a kilometre, never the pin. Maps use Leaflet with OpenStreetMap tiles.

## Stack

| Part | Tech |
|---|---|
| API | ASP.NET Core (.NET 10) minimal APIs, EF Core 10 + SQLite, JWT auth |
| Web | React 19 + TypeScript + Vite, React Router, lucide icons, hand-written CSS on the Microsoft Teams (Fluent 2) palette |
| Tests | xUnit: pricing rules and the offer flow against in-memory SQLite |

```
src/BookADeal.Api/
  Domain/Entities.cs         users, properties, room types, calendar, bookings, offers, reviews, settings
  Pricing/PricingEngine.cs   quotes, tier floors, classification (the core rules)
  Services/                  stays & availability, bookings, offers, deal tokens, auth, background jobs
  Endpoints/                 public, guest, owner (/api/owner), admin (/api/admin), uploads
  Data/SeedData.cs           demo data: ~45 listings across Albania, past stays, open offers
tests/BookADeal.Tests/       pricing, map-area search and offer-flow tests
web/src/
  pages/                     guest site: home → finding stays (3 s) → results → property → confirm
  pages/owner/               host portal: dashboard, listings + editor (tiers, photos, calendar), offers, bookings
  pages/admin/               admin panel: overview, properties, users, bookings, offers, settings
```

## Run it locally

Prerequisites: .NET 10 SDK and Node 20+.

```powershell
dotnet run --project src/BookADeal.Api
```

```powershell
cd web; npm install; npm run dev
```

Open http://localhost:5173. The API listens on http://localhost:5080 and Vite proxies `/api` and `/uploads` to it. The SQLite database (`src/BookADeal.Api/bookadeal.db`) is created from the EF migrations and seeded on first start; delete it to start over.

**Changing the data model:** add a migration. Deploys then update the live database in place instead of resetting it.

```powershell
dotnet tool restore
dotnet ef migrations add <Name> --project src/BookADeal.Api --output-dir Data/Migrations
```

### Demo accounts

All use the password `Bookadeal!2026` (development seed only). In development the sign-in page also has one-click buttons for them.

| Role | Email |
|---|---|
| Guest | guest@bookadeal.test |
| Host | owner@bookadeal.test (also elira@, gentian@, blerina@) |
| Admin | admin@bookadeal.test |

Try the brief's example: search **Tirana**, 3 nights, budget **€300**. Pick weekday nights (weekends can cost more). You get a stay close to €300 (Tirana e Re Boutique, €300), instant deals (Skanderbeg Square Hotel: €360 → €300) and one hidden special deal; cheaper stays such as the €25 hostel don't show. Signed in as the guest, your €300 is sent to its owner automatically. Sign in as `elira@bookadeal.test` in another browser within 5 minutes to accept it, and watch the card unlock on the guest's results page. Both windows can be changed in Admin → Settings.

### Tests

```powershell
dotnet test
```

### Single-process build

```powershell
cd web; npm run build
```

This writes the app into `src/BookADeal.Api/wwwroot`, so `dotnet run --project src/BookADeal.Api` serves the site and the API together on port 5080.

## Deploy to Render

The repo has a [`Dockerfile`](Dockerfile) (builds the React app and the API into one container) and a [`render.yaml`](render.yaml) Blueprint.

1. Push this repo to GitHub (a private repo is fine).
2. On [render.com](https://render.com), sign in with GitHub, then **New → Blueprint**, pick the repo and **Apply**.
3. Render builds the image (about 5–10 minutes the first time) and serves it at `https://bookadeal-xxxx.onrender.com`. Every push to `main` redeploys.

Render generates two secrets on the service's **Environment** tab:
- `Jwt__SigningKey` signs sign-in tokens.
- `Seed__DemoPassword` is the password of all the demo accounts on the deployed site. The development password in this README does **not** work there, and the sign-in page has no demo buttons in production builds.

The Blueprint runs on the **Starter** instance with a 1 GB **persistent disk** at `/app/App_Data`, which holds the SQLite database, uploaded photos and signing keys. Data survives deploys and restarts: the demo data is seeded only into an empty database, and schema changes arrive as EF migrations. Free instances can't have a disk, so there every deploy or restart starts from an empty database.

With a disk, Render can't do zero-downtime deploys: the site is unavailable for a few seconds while a deploy switches over. To back up, download `/app/App_Data/bookadeal.db` from the service's Shell tab, or move to Postgres when you need more.

## Before going to production

- Set `Jwt:SigningKey` (32+ characters) through user secrets or an environment variable; the development key lives in `appsettings.Development.json` only.
- For more traffic or several instances, swap SQLite for Postgres or SQL Server (new migrations, and remove the decimal→double conversion in `AppDbContext`).
- Payments are "pay at the property" for now; there is no card capture or hold yet.
- Uploaded photos go to `App_Data/uploads` on disk; move them to blob storage.
- Demo photos are hot-linked from Unsplash; replace them with your own.
- Maps load tiles from OpenStreetMap's own servers, which are fine for light use only. Before real traffic, switch `TILES` in `web/src/lib/map.ts` to a paid tile service (MapTiler, Stadia, Mapbox…).
- Consider rate-limiting search per guest, so nobody can probe owners' floors by repeatedly searching with lower budgets.
