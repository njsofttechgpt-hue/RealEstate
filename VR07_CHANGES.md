# VR07 Changes

- `src/services/sacchidanandApi.js`: new JWT login URL, token-only API call for companies, robust Data JSON parsing, no MVC cookie logout.
- `src/components/CompanySelector.jsx` and `.css`: reusable searchable selector with keyboard escape and outside dismissal.
- `src/components/ThemeCustomizer.jsx`: company picker above Layout settings (side panel in screenshots).
- `src/components/HorizontalMenu.jsx`: same picker at top of the vertical left sidebar (not in compact horizontal bar).
- `src/layouts/MainLayout.jsx`: passes shared selected-company state to the two panels.
- `src/App.jsx`: calls companies API after JWT login; company selection with confirmation and storage; logout cleanup.
- `src/pages/sacchidanand-dashboard.jsx`: uses React selected company instead of MVC cookie-company POST.
- `.env`, `.env.example`: point at `/ReactWebAPI/AppLogin`.
- `postman/`: importable login/companies JWT API collection.

The old MVC changeCompany action requires cookie auth and was not called. All server code unchanged.
