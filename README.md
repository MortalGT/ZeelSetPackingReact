# SAP Set Packing – Bulk Upload Utility

Internal utility to perform an initial bulk upload of Set Packing data into SAP S/4HANA Cloud.
It reads an Excel file, groups the rows into SAP RAP OData payloads, posts them to SAP through a
Vercel serverless function, and generates a result Excel showing the status of every record.

## Architecture

```text
React Application (Vite + MUI)
        │  POST grouped payload
        ▼
Vercel Serverless API (/api/upload)
        │  Basic Auth + CSRF token
        ▼
SAP RAP OData V4 API (Header entity, deep insert with _Item)
```

The SAP credentials exist **only** in the serverless function (Vercel Environment Variables).
The browser never sees the SAP URL, username, or password.

## Project structure

```
/
├── api/
│   └── upload.ts            Vercel serverless function (CSRF fetch + POST to SAP)
├── src/
│   ├── components/
│   │   ├── SummaryCards.tsx     Total / Success / Failure counters
│   │   └── UploadProgress.tsx   Sequential upload progress bar
│   ├── services/
│   │   └── uploadService.ts     Calls /api/upload
│   ├── utils/
│   │   ├── excelUtils.ts        Parse Excel, template download, result Excel
│   │   ├── grouping.ts          Group rows by Counter (one SAP document per Counter)
│   │   └── validation.ts        Required-field and numeric validation
│   ├── App.tsx
│   ├── main.tsx
│   └── types.ts
├── .env.example
├── package.json
└── README.md
```

## How it works

1. **Download Sample Template** – gets an `.xlsx` with the 17 expected columns (Counter first)
   and three sample rows showing two Counter groups.
2. **Upload Excel** – the file is parsed with SheetJS and each row is validated:
   - Required: Counter, PostingDate, DocumentDate, HeaderText, Plant, SalesOrder,
     SalesOrderItem, BarcodeNumber, Batch, ProductionOrder
   - Numeric: Quantity > 0, PackingRatio > 0
   - `SalesOrderItem` is zero-padded to 6 digits and `ProductionOrder` to 12 digits
     (Excel strips leading zeros from numeric cells).
3. **Upload to SAP** – valid rows are grouped by their **Counter** value: all rows with the
   same Counter become one deep-insert payload (`Header` + `_Item[]`) and therefore one SAP
   document. The header fields are taken from the first row of each Counter group, and
   `PackingRatio`/`Quantity` are sent as 3-decimal strings (e.g. `"6.000"`). Payloads are
   sent sequentially to `/api/upload`; each response is awaited before the next Counter is
   processed. Invalid rows are skipped and reported with their validation errors.
4. **Download Result Excel** – original columns plus `Status`, `SAP Message`, and
   `Material Document Number`. Successful rows are highlighted green, failed rows red.
   File name: `Upload_Result_YYYYMMDD_HHMMSS.xlsx`.

## Setup

```bash
npm install
```

Create your local env file from the example (used by `vercel dev`):

```bash
cp .env.example .env
# then fill in the real SAP password
```

## Local development

The `/api/upload` function is a Vercel serverless function, so the easiest way to run the
full stack locally is the Vercel CLI:

```bash
npm install -g vercel
vercel dev
```

Alternatively, run both dev servers side by side (Vite proxies `/api` to port 3000):

```bash
vercel dev --listen 3000   # terminal 1 – serverless API
npm run dev                # terminal 2 – frontend on http://localhost:5173
```

`npm run dev` alone runs the frontend; parsing, validation, template and result Excel all work,
but "Upload to SAP" needs the API running.

## Build

```bash
npm run build
```

## Deploy to Vercel

1. Push the repository to GitHub (or use `vercel` from the CLI).
2. Import the project in Vercel – it auto-detects Vite and the `api/` folder.
3. Add the Environment Variables under **Project → Settings → Environment Variables**:

   | Name           | Value                                                        |
   | -------------- | ------------------------------------------------------------ |
   | `SAP_API_URL`  | `https://my433482-api.s4hana.cloud.sap/sap/opu/odata4/sap/zpp_set_packing/srvd_a2x/sap/zsd_set_packing/0001/Header` |
   | `SAP_USERNAME` | `BAS_USER`                                                    |
   | `SAP_PASSWORD` | the communication user's password                             |

4. Deploy. The app is served as a static Vite build and `/api/upload` runs as a
   Node.js serverless function.

## Notes

- Payloads are processed **sequentially** to avoid overloading SAP and to keep
  progress reporting simple.
- The serverless function fetches an `x-csrf-token` (required by SAP RAP for
  modifying requests) before each POST and forwards the SAP session cookies.
- SAP errors are returned per group; one failing group does not stop the run.

