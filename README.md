# VR08 — Project Details API + React UI

See `VR08_PROJECT_DETAILS.md` for setup and backend instructions.

# VR07 — Sacchidanand React + Vite

Based on the complete VR06 React template. No MVC controllers, stored procedures or DB tables were changed.

## Changes in this version

- Login POST: `VITE_URL + '/ReactWebAPI/AppLogin'` (form-urlencoded `username`, `mpwd`).
- Keeps the JWT in memory for API requests and in `sessionStorage` for same-tab refresh restoration; it is never stored in `localStorage`. The session ends on backend token expiration or after one hour without application activity.
- Parses `{ResponseCode:101, Data: "JSON_ARRAY_STRING"}` into `CPCODE`, `NAME`, `FULL_NAME` rows.
- Searchable company picker in the theme customization side panel and the vertical left navigation.
- Selecting a company asks for confirmation, saves `SelectedCpCode`, `SelectedCpName`, `SelectedCpUser` in `localStorage`, and updates the React dashboard picker. Values are retained for the same user across logins, and cleared if a different user signs in.
- All VR06 menus, 48 temporary pages, original Velzon assets, layouts and demo components are retained.

## Setup

```bash
npm install
npm run dev
```

`.env`:

```env
VITE_URL=https://idcard.njsofttech.in
VITE_LOGIN_PATH=/ReactWebAPI/AppLogin
```

The Postman collection is supplied separately and also under `postman/`.

## Important backend boundary

The provided `ReactWebAPIController.getUserCompaniesDetails` API is read-only; it does **not** change the selected company inside the JWT. `/Admin/changeCompnay` in the sample is an old MVC cookie-based action and is intentionally **not called** by React. To make server-side reports/charts respect the selected company, a new Bearer-authorized API must validate the chosen `CPCODE` against the user's allowed companies and either issue an updated JWT or accept/validate the company code for each query. Until then the selection is for the React UI and local persistence only.

The JWT is limited to the current tab's `sessionStorage` to restore authentication across page refreshes and is cleared on logout or expiration. Activity timestamps are also kept in `sessionStorage` so refreshing does not restart the one-hour inactivity timeout. Protected actions must still be authorized in the ASP.NET Core backend. Allow CORS origin `http://localhost:5173` and `Authorization` header as shown in the user's Program.cs.
