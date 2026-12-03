# How to refresh the nitro dashboard

Live page: https://nitrotracking-u7qt.vercel.app/
The page reads `data.json` in the main folder of this repo. Vercel redeploys about 30 seconds after `data.json` changes on GitHub.

## Steps

1. Run the three Square reporting queries below (Square connector, service `reporting`, method `load`). Each pulls everything since launch, so there's nothing to merge by hand.
2. Save the three answers as `hourly.json`, `store.json` and `trio.json` in one folder.
3. Run `node refresh/build.mjs <that folder> "Thu Dec 3, 1:29pm"`. It writes `data.json`. Use "(day closed)" in the label after 6pm.
4. Replace `data.json` in this repo with the new file (edit it on GitHub, select all, paste, commit to main).
5. Reload the Vercel page and check the "numbers as of" label.

## The three queries

Always use `ProductMixReport.local_created_at` with `"timezone": "UTC"`. That field is already store-local time, so any other timezone shifts it twice. Change the end date to today.

**hourly.json** (nitro by hour)
```json
{"query": {"measures": ["ProductMixReport.items_sold_quantity", "ProductMixReport.net_sales"],
  "timeDimensions": [{"dimension": "ProductMixReport.local_created_at", "granularity": "hour", "dateRange": ["2026-11-14T00:00:00", "2026-12-31T23:59:59"]}],
  "filters": [{"member": "ProductMixReport.location_id", "operator": "equals", "values": ["L4N0BY8NNZ6F2"]},
              {"member": "ProductMixReport.item_name", "operator": "equals", "values": ["Nitro - Salted Brown Butter Oat Latte"]}],
  "timezone": "UTC", "limit": 5000}}
```

**store.json** (whole store net sales by day)
```json
{"query": {"measures": ["ProductMixReport.items_sold_quantity", "ProductMixReport.net_sales"],
  "timeDimensions": [{"dimension": "ProductMixReport.local_created_at", "granularity": "day", "dateRange": ["2026-11-14T00:00:00", "2026-12-31T23:59:59"]}],
  "filters": [{"member": "ProductMixReport.location_id", "operator": "equals", "values": ["L4N0BY8NNZ6F2"]}],
  "timezone": "UTC", "limit": 5000}}
```

**trio.json** (the three featured drinks by day)
```json
{"query": {"measures": ["ProductMixReport.items_sold_quantity", "ProductMixReport.net_sales"],
  "dimensions": ["ProductMixReport.item_name"],
  "timeDimensions": [{"dimension": "ProductMixReport.local_created_at", "granularity": "day", "dateRange": ["2026-11-14T00:00:00", "2026-12-31T23:59:59"]}],
  "filters": [{"member": "ProductMixReport.location_id", "operator": "equals", "values": ["L4N0BY8NNZ6F2"]},
              {"member": "ProductMixReport.item_name", "operator": "equals", "values": ["Nitro - Salted Brown Butter Oat Latte", "Caramel Brulee Latte", "Toasted Marshmallow Mocha"]}],
  "timezone": "UTC", "limit": 5000}}
```

## Settings (top of build.mjs)

- Store: Purebread 5th, Mount Pleasant, Square location `L4N0BY8NNZ6F2`. Launch date Nov 14, 2026.
- Equipment: $4,605.21. Price: $7.90.
- Cost per drink: $2.35 from Nov 25, 2026; $2.65 before that (set in `compute`, `OLD_COST` and `COST_CHANGE`).
- The page itself (`index.html`) builds the weekly view from `data.json`, so it needs no changes for a refresh.

## Prompt for a new Claude chat

> I have a nitro latte dashboard at https://nitrotracking-u7qt.vercel.app/ built from the GitHub repo mikaelag1234/nitrotracking. Read refresh/README.md in that repo. When I say "refresh", pull the three Square queries it lists, build data.json with refresh/build.mjs, replace data.json in the repo on GitHub, check the Vercel page, then give me a short summary of today, yesterday, since launch and the weekly trend.
