# White Gold — Live-Only Cloud Firestore Schema & Rules Parity

This document defines the **Cloud Firestore** schema shared in real time between **White Gold Web** and **Android**, reflecting the enforced constraints in `/firestore.rules` and the live-only Web client configuration (`memoryLocalCache()`).

---

## 1. Project, Database & Cache Policy

- **Firebase Project ID:** `white-gold-494421`
- **Named Firestore Database ID:** `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`
- **Web Local Cache Policy:** **Strictly live online-only (`memoryLocalCache()`)** — NO IndexedDB offline Firestore cache. Offline / sandbox work uses the completely separate `white_gold_local_db` IndexedDB store (see [`DRIVE_JSON_SCHEMA.md`](DRIVE_JSON_SCHEMA.md)).
- **Authentication Providers:** Email/Password (Sign In, Sign Up, Password Reset) and Google Sign-In (`signInWithPopup`).
- **Security Model:** Strict default-deny root; owner-only access (`request.auth != null && request.auth.uid == userId`).
- **Document IDs:** Must match `^[a-zA-Z0-9_-]{1,128}$`.
- **Timestamps:** Every document stores `createdAt` and `updatedAt` Firestore `timestamp` values (`<= request.time`). On updates, `userId` and `createdAt` are immutable.

---

## 2. Owner-Scoped Collections (`/users/{userId}/...`)

### 2.1 `pricingModels/{modelId}`

Required keys: `userId`, `pricingModelName`, `unitSystem`, `sizes`, `categories`, `archived`, `createdAt`, `updatedAt`.  
Optional allowlisted keys: `exportTag`, `exportName`, `exportDateLabel`, `exportFontSize`, `exportHeaderMode`.

| Field | Enforced Rules Type / Bounds |
| :--- | :--- |
| `userId` | `string == auth.uid` |
| `pricingModelName` | `string` (1–120 chars), canonical `A_25-10_tag` |
| `unitSystem` | `"package" \| "piece"` |
| `sizes` | `list` (1–60 items); `sizes[0]` must be `int` |
| `categories` | `list` (0–40 items); element `0` must be `map` |
| `archived` | `bool` (lazy-loaded / tabbed in UI) |
| `exportTag` | `string` (`<= 80` chars) |
| `exportName` | `string` (`<= 80` chars) |
| `exportDateLabel` | `string` (`<= 40` chars) |
| `exportFontSize` | `string` (`<= 16` chars) — **enforced as string in `firestore.rules`** |
| `exportHeaderMode` | `"auto" \| "three-zone" \| "two-zone"` |

> **Strict Rules Invariant (vs. `firebase-blueprint.json`):** `firestore.rules` enforces `exportFontSize` as a **`string`** (`<= 16`), `exportTag <= 80`, `exportName <= 80`, and `exportDateLabel <= 40` (stricter than the blueprint's looser/numeric hints). Both Web and Android must serialize strictly to `firestore.rules`.

---

### 2.2 `bills/{billId}`

Required & **only** allowlisted keys: `userId`, `billNumber`, `billDateMillis`, `clientName`, `modelId`, `modelName`, `unitSystem`, `displayUnitSystem`, `items`, `billTotal`, `createdAt`, `updatedAt`.

| Field | Enforced Rules Type / Bounds |
| :--- | :--- |
| `billNumber` | `string` (1–80 chars) |
| `billDateMillis` | `number >= 0` |
| `clientName` | `string` (`<= 120` chars) |
| `modelId` | `string` (`<= 128` chars) |
| `modelName` | `string` (`<= 120` chars) |
| `unitSystem` | `"package" \| "piece"` |
| `displayUnitSystem` | `"package" \| "piece"` |
| `items` | `list` (0–300 maps; supports negative unit prices for discounts and optional per-item `mid`/`mn` for multi-model bills) |
| `billTotal` | `number >= 0` |

---

### 2.3 `customers/{customerId}`

Required & **only** allowlisted keys: `userId`, `name`, `phone`, `address`, `notes`, `defaultModelId`, `defaultModelName`, `defaultUnitSystem`, `createdAt`, `updatedAt`.

| Field | Enforced Rules Type / Bounds |
| :--- | :--- |
| `name` | `string` (1–120 chars) |
| `phone` | `string` (`<= 40` chars) |
| `address` | `string` (`<= 200` chars) |
| `notes` | `string` (`<= 500` chars) |
| `defaultModelId` | `string` (`<= 128` chars) |
| `defaultModelName` | `string` (`<= 120` chars) |
| `defaultUnitSystem` | `"" \| "package" \| "piece"` |

---

### 2.4 `settings/{settingsId}`

Required keys: `userId`, `companyName`, `companyPhone`, `companyAddress`, `companyFooter`, `pngQuality`, `createdAt`, `updatedAt`.  
Optional allowlisted keys: `companyLogoBase64`, `modelThemes`.

| Field | Enforced Rules Type / Bounds |
| :--- | :--- |
| `companyName` | `string` (1–120 chars) |
| `companyPhone` | `string` (`<= 60` chars) |
| `companyAddress` | `string` (`<= 240` chars) |
| `companyFooter` | `string` (`<= 300` chars) |
| `companyLogoBase64` | `string` (`<= 400000` chars) |
| `pngQuality` | `"standard" \| "high" \| "ultra"` |
| `modelThemes` | `map` (`<= 20` keys; validated `#RRGGBB` hex colors per `A/B/C/D/افتراضي`) |

---

### 2.5 `fabricProfiles/{profileId}`

Required keys: `userId`, `name`, `rawInputMode`, `yarnPriceUsd`, `weavingCostEgp`, `directRawPriceEgp`, `weightLossPercent`, `lossCalcMode`, `dyeingCostPerKg`, `stageTwoPercent`, `stageTwoFixedEgp`, `stageTwoCalcMode`, `defaultProfile`, `createdAt`, `updatedAt`.  
Optional allowlisted key: `effectivePoints` (`list` of 0–60 maps).

- `rawInputMode`: `"usd_formula" \| "direct_egp"`
- `lossCalcMode` / `stageTwoCalcMode`: `"yield_loss" \| "markup"`
- Amounts: `number` (`0..1,000,000`); percentages: `number` (`0 <= v < 100`).

---

### 2.6 `sewingProfiles/{profileId}`

Required keys: `userId`, `name`, `cuttingLossPercent`, `cuttingCalcMode`, `sewingCostPerKg`, `traderMarginMode`, `traderMarginValue`, `defaultProfile`, `createdAt`, `updatedAt`.  
Optional allowlisted key: `effectivePoints` (`list` of 0–60 maps).

- `cuttingCalcMode`: `"yield_loss" \| "markup"`
- `traderMarginMode`: `"fixed" \| "percent"`
- Amounts: `number` (`0..1,000,000`); `cuttingLossPercent`: `number` (`0 <= v < 100`).

---

### 2.7 `costingEntries/{entryId}`

Required & **only** allowlisted keys: `userId`, `entryDateMillis`, `dateLabel`, `usdRateUsed`, `fabricProfileId`, `fabricProfileName`, `sewingProfileId`, `sewingProfileName`, `rawFabricPrice`, `afterDyeingStage1Price`, `afterDyeingPrice`, `afterCuttingPrice`, `finishedGarmentPrice`, `traderSellingPrice`, `notes`, `createdAt`, `updatedAt`.

| Field | Enforced Rules Type / Bounds |
| :--- | :--- |
| `entryDateMillis` | `number >= 0` |
| `dateLabel` | `string` (1–40 chars) |
| `usdRateUsed`, stage prices | `number` (`0..1,000,000`) |
| `fabricProfileId` / `sewingProfileId` | `string` (`<= 128` chars) |
| `fabricProfileName` / `sewingProfileName` | `string` (`<= 120` chars) |
| `notes` | `string` (`<= 300` chars — stricter than blueprint's `500`) |

> **Strict Rules Invariant:** `dayKey` is **not** allowlisted on `costingEntries` in `firestore.rules`. Clients strip it before writing and derive `dayKey` from `dateLabel` on read.

---

## 3. Web ↔ Android ↔ JSON v1 Parity Matrix

| Concept | Web App | Android App | JSON v1 (`data[]`) | Firestore (Live-Only Web) |
| :--- | :--- | :--- | :--- | :--- |
| Cloud Cache Policy | `memoryLocalCache()` (online-only) | Firestore SDK | Offline export/import | Live server reads/writes |
| Local Sandbox Store | IndexedDB `white_gold_local_db` | Separate local import store | `{ schemaVersion: 1, app, exportedAt, source, data }` | Never mixed with cloud |
| Model Key Format | `A_25-10_tag` | `A_25-10_tag` | `pricingModelName` | `pricingModelName` |
| Export Font Size | string (`"14"`) | string (`"14"`) | inside `pricingModelData` | `exportFontSize` (string) |
| Multi-Model Bill Item | `sourceModelId` / `sourceModelName` | `mid` / `mn` | `bi[].mid` / `bi[].mn` | `items[].mid` / `items[].mn` |
| Profile Timeline | `DESC` default, emerald active | `DESC` default, emerald active | `effectivePoints[]` | `effectivePoints[]` |
| Costing Override Day | `dayKey` derived from `dateLabel` | `dayKey` derived from `dateLabel` | `dayKey` + `dateLabel` | `dateLabel` + `entryDateMillis` |
| Negative Discounts | LTR-isolated (`-250`) | `LayoutDirection.Ltr` (`-250`) | `p < 0`, `s: -1` | `items[].p < 0`, `billTotal >= 0` |
| Price Update Pipeline | Unified `#wg-adjust-pipeline-host` | Unified Single/Bulk pipeline | Standard `pricingModel` | `pricingModels/{modelId}` |
