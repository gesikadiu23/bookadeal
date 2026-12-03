# Demo hosts and listings

Creates **100 demo hosts** (`firstname.lastname@bookadeal.com`) and **500 fictional listings** in 29 real Albanian places, through the site's own API (the same calls the *List your property* pages make). Listings go live as soon as they're created.

The properties and hosts are made up: real towns, beaches and neighbourhoods, invented names. The photos are free [Unsplash](https://unsplash.com/license) stock shots, not pictures of these places. Don't add real hotels without the owner's agreement.

| File | What it is |
|---|---|
| `handwritten.json` | The first 100 listings and their 20 hosts, written by hand. |
| `photos.json` | About 840 hand-checked Unsplash photo IDs, grouped as exteriors, rooms, pools, villas, stone houses, cabins and so on. |
| `places.json` | Coordinates of every town and area the listings use (from OpenStreetMap, checked by hand), how far listings spread around each, and which way is inland on the coast. |
| `generate-listings.mjs` | Adds 400 more listings and 80 more hosts, picks photos for all 500, drops each on the map near its area (on the land side), gives bigger hotels, resorts, hostels and some apartment blocks extra room types, and about half of them weekend prices. Writes `listings.json`. Same output every run. |
| `listings.json` | What the script loads. Generated: change the files above or the generator, then run `node generate-listings.mjs`. |
| `Create-DemoListings.ps1` | Loads `listings.json` into a site. |

## Run it

From the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\demo-listings\Create-DemoListings.ps1
```

It asks for **a password for the demo hosts** (8+ characters, shared by all 100). You can sign in as any host with it. Nothing is saved.

Running it again is safe: existing hosts sign in, and listings a host already has (same name) aren't created again. If one's map pin or room types differ from `listings.json`, just those are updated. Against the live site it takes about 5–10 minutes.

Options: `-BaseUrl http://localhost:5080` (local site), `-UpdateOnly` (see below), `-AdminEmail`.

### Updating listings that are already on the site

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\demo-listings\Create-DemoListings.ps1 -UpdateOnly
```

Needs only the admin password for `admin@bookadeal.test` (on Render: `Seed__DemoPassword` on the service's **Environment** tab), not the hosts' password. For each demo listing on the site it sets the map pin and room types (with their prices and weekend prices) from `listings.json`, and leaves everything else as it is. Use it after a deploy that adds fields, such as the maps and room types. About 3–5 minutes against the live site.

## Keeping the data on Render

The service runs on the Starter instance with a persistent disk at `/app/App_Data` (see `render.yaml`), so the listings survive deploys and restarts. On the free plan they would be wiped on every deploy or restart.
