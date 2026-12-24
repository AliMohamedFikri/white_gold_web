# White Gold — JSON v1 Export Envelope & Local IndexedDB Schema

> **Migration Note (Google Drive Removed):** Active Google Drive backup uploads have been removed from the UI. This document now serves as the authoritative reference for the **`schemaVersion: 1` JSON export/import envelope** and the isolated **Local Mode IndexedDB (`white_gold_local_db`)** store used by **White Gold Web** (`assets/js/wg-local-db.js`).

---

## 1. Versioned Export Envelope (`schemaVersion: 1`)

Both **Local Mode** and **Account Mode** export JSON files from **Settings → التخزين والنسخ الاحتياطي** using this exact envelope:

```json
{
  "schemaVersion": 1,
  "app": "white-gold",
  "exportedAt": "2026-12-24T12:00:00.000Z",
  "source": "local",
  "data": [
    { "type": "pricingModel", "pricingModelName": "A_25-10_حريمي", "data": [] },
    { "type": "bill", "__backendId": "bill_1", "bn": "INV-1734873000000" }
  ]
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `schemaVersion` | `number` (`1`) | Yes | Strictly validated integer version. Unversioned arrays or versions `!= 1` are rejected cleanly on import. |
| `app` | `"white-gold"` | Yes | Application identifier. |
| `exportedAt` | `string` (ISO-8601) | Yes | Timestamp of export generation. |
| `source` | `"local" \| "firebase"` | Yes | Origin workspace where the backup was generated. |
| `data` | `Array<Record>` | Yes | Array of typed White Gold records (see Section 3). |

---

## 2. Isolated Local Mode IndexedDB (`white_gold_local_db`)

Local Mode runs strictly inside browser IndexedDB (`DB_NAME = 'white_gold_local_db'`, `DB_VERSION = 1`), completely separated from Firebase Authentication and live-only Cloud Firestore:

| Object Store | Key Path | Stored Shape |
| :--- | :--- | :--- |
| `records` | `id: "workspace"` | `{ id: "workspace", data: Array<Record> }` |
| `meta` | `id: "meta"` | `{ id: "meta", source: "seed" \| "json" \| "", sourceFileName, dirtySinceExport, lastExportAt, lastModifiedAt, counts }` |

- **`dirtySinceExport`**: Set to `true` on any local create/update/delete/raw write; cleared after JSON export or initial seed/load. Triggers `beforeunload` warning + in-app confirmation modal before exiting Local Mode or clearing local data.
- **Counts Object**: `{ activeModels, archivedModels, bills, customers, profiles, costingEntries, settings, total }`.
- **Import Guard**: Logged-in Cloud Account Mode intentionally disables direct JSON import; files are imported in Local Mode first, then safely promoted via the **4-stage non-destructive Local → Account merge pipeline**.

---

## 3. Record Types Inside `data[]`

### 3.1 `pricingModel` (Grouped Format in Local DB / Export)

```json
{
  "type": "pricingModel",
  "pricingModelName": "A_25-10_حريمي",
  "data": [
    {
      "__backendId": "pm_1714000000000",
      "pricingModelName": "A_25-10_حريمي",
      "archived": false,
      "isDeleted": false,
      "pricingModelData": "{\"sizes\":[44,46,48,50,52,54],\"unitSystem\":\"package\",\"exportTag\":\"\",\"exportName\":\"\",\"exportDateLabel\":\"\",\"exportFontSize\":\"14\",\"exportHeaderMode\":\"auto\",\"categories\":[{\"name\":\"سليب\",\"prices\":[{\"size\":44,\"price\":45},{\"size\":46,\"price\":50}]}]}",
      "createdAt": "2026-12-22T12:00:00.000Z",
      "updatedAt": "2026-12-22T12:00:00.000Z"
    }
  ]
}
```

- Canonical model key format: `<Code>_<DD-MM>[_<Tag>]` (`A` = `علبة 1`, `B` = `علبة 2`, `C` = `كيس 1`, `D` = `كيس 2`).
- `pricingModelData` JSON string holds explicit `sizes` (1–60 ints), `unitSystem` (`"package"` | `"piece"`), `categories` (up to 40), and optional export metadata (`exportTag`, `exportName`, `exportDateLabel`, `exportFontSize` as string, `exportHeaderMode`: `"auto" | "three-zone" | "two-zone"`).
- Legacy flat `pricingModel` records (without nested `data[]`) continue to normalize cleanly on load.

### 3.2 `bill`

```json
{
  "type": "bill",
  "__backendId": "bill_1734873000001",
  "bn": "INV-1734873000000",
  "bd": "2026-12-22T12:00:00.000Z",
  "bc": "محل قطنيات",
  "mi": "model_id_primary",
  "mn": "C_25-10_محمد_عويس",
  "unitSystem": "package",
  "displayUnitSystem": "package",
  "bi": [
    { "n": "سليب", "c": 0, "s": 26, "q": 1, "p": 169.0, "mid": "model_id_1", "mn": "C_25-10" },
    { "n": "سليب", "c": 0, "s": 26, "q": 1, "p": 195.0, "mid": "model_id_2", "mn": "C_25-10_محمد_عويس" },
    { "n": "خصم - نقدي", "s": -1, "q": 1, "p": -20.0 }
  ],
  "bt": 344.0
}
```

- Standard items: `c` (category index inside the item's own source model), `s` (size int), `q` (qty), `p` (unit price), optional `n`, optional additive `mid` / `mn` for multi-model invoices.
- Custom / discount items: `s: -1`, `n` (label), `q`, `p` (negative allowed for discounts; always displayed LTR-isolated).
- Missing `mid`/`mn` on legacy bills falls back to bill-level `mi`/`mn`.

### 3.3 `customer`

```json
{
  "type": "customer",
  "__backendId": "cust_1714000000002",
  "name": "محل النور",
  "phone": "01000000000",
  "address": "القاهرة",
  "notes": "",
  "defaultModelId": "pm_1714000000000",
  "defaultModelName": "A_25-10_حريمي",
  "defaultUnitSystem": "package"
}
```

### 3.4 `settings` (Company Branding & Export Styles)

Note: In Local DB and JSON v1 backups, settings records use `type: "settings"` (matching `wg-local-db.js` `computeCounts`). Fields: `companyName`, `companyPhone`, `companyAddress`, `companyFooter`, optional `companyLogoBase64` (`<= 400000` chars), `pngQuality` (`"standard" | "high" | "ultra"`), `modelThemes` (up to 20 keys).

### 3.5 `fabricProfile` & `sewingProfile`

- Contain top-level default parameters plus `effectivePoints[]` (up to 60 dated `YYYY-MM-DD` snapshots).
- Displayed in descending (`DESC`) chronological order on the Profile Timeline with the newest active point highlighted in **emerald**.

### 3.6 `costingEntry`

Manual per-day costing override (`entryDateMillis`, `dateLabel`, `usdRateUsed`, profile IDs/names, stage prices, `notes <= 300`). `dayKey` is derived from `dateLabel` when persisting to Cloud Firestore because `dayKey` is not allowlisted in `firestore.rules`.

---

## 4. Merge Pipeline Collision Rules (Local → Account)

When upgrading Local IndexedDB data into a signed-in Cloud Firestore account:
- Collisions are checked by both **record ID** (`__backendId`) and **natural keys** (model name, bill number, customer name).
- User resolutions per conflict: **Keep account** (skip), **Overwrite with local**, or **Keep both as copy** (generates new ID/key; disabled for singleton `settings`).
- **Strictly non-destructive:** zero deletes of existing cloud records.
