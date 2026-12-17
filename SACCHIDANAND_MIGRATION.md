# Sacchidanand MVC 10 → VR01 React (Phase 1)

Source audited: SACCHIDANAND_ADMIN_Core201126(1).zip. **No MVC source code is included or altered in this frontend ZIP.**

## Implemented
- New React page `/sacchidanand-dashboard` (also `/`), connected to existing MVC GET actions for business/plot charts, company status and projects.
- 7/More horizontal menu and original vertical Velzon layout remain selectable.
- Original dashboard Company/Executive dropdown options are read only from `GET /Admin/Dashboard` HTML on the authenticated MVC origin, extracting option text with DOMParser. This temporary compatibility technique retains server-defined permissions but depends on the old view being available. It must be revisited when converting that page on the server.
- Company changes use **existing** `/Admin/changeCompnay` action **only after the user explicitly confirms**; no database write actions are invoked automatically.
- Original MVC quick links remain external navigation until those pages are individually converted.

## Integration / security
The current MVC auth uses cookies, JWT and session. Running React at `http://localhost:5173` does **not** inherit the login session from `https://jaisacchidanand.co.in`. Direct cross-origin calls are subject to browser CORS/cookie policies. For real data testing, serve React and MVC under the same secure origin using routing/reverse proxy, or use a separately configured local development reverse proxy. Do not disable CORS security or expose cookies/tokens to JavaScript.

Optional: `VITE_URL` sets the action method API base, but using the live origin from localhost alone does not solve CORS/authentication. Recommended to leave unset when React is deployed under the MVC domain.

## Verified endpoint shapes (source code)
- `GET /Report/GetBusinessChartData?id=0&pc=0&type=CurrentYear&mc=0`: `JsonResult` containing serialized JSON string with `ChartData`, `Months`. Company is derived from `SessionManager.CPCODE`, not `id`.
- `GET /Report/GetPlotsAvailabilityChartData?id=0&pc=0&mc=0`: JSON-encoded string with `qtyData`, `Type`. Company is from `SessionManager.CPCODE`.
- `GET /Report/GetProjectDetailsList`: JSON string array, `PROJECT_CODE`, `NAME`; based on session company.
- `GET /Admin/getCompnay`: response object with `ResponseCode`, `Data.CPCODE`, `Data.CPNAME`.
- `POST /Admin/changeCompnay`: form data `cpCode`, `cpName`, updates authenticated company and signs in again.

## Still to convert
Role-aware menu (currently Velzon demo items), authentication and 2FA screens, all other MVC views, reports/data tables, forms/upload workflows, print/PDF views, and validation/permission behavior. The current package is a first integration, **not a completed 179-view port**.

## Run
`npm install`
`npm run dev`

Once deployed under the authenticated MVC origin, open the React route and compare the values/charts against `/Admin/Dashboard`.
