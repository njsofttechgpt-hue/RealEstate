# Sacchidanand VR10 — core API integration update

API: https://idcard.njsofttech.in

## Delivery scope

This is the React source project with integrated login, company selection, menus, Dashboard, Project Details and Plot Details, plus MVC JWT API changes. It is **not yet the full MVC-to-React conversion**. The other 46 menu workflows retain their original placeholders. MODULE_STATUS.md lists every page; those remaining forms, reports, uploads, approvals and notifications still require implementation.

## Publish the API changes first

Copy the following files from `backend/SACCHIDANAND_ADMIN_Core/` into the corresponding folders of your existing API project:

- Controllers/ReactWebAPIController.cs
- Repositories/ReactWebAPIRepository.cs
- Helpers/ReactPermissionHelper.cs

Build and publish the existing .NET project normally. Keep the existing appsettings, database, MVC controllers/views, image helper and model files. No database/schema changes are supplied or required by this patch. The old `backend/ReactWebAPI_ProjectActions.cs.txt` is historical reference; do not paste it over this controller.

Menu permissions are cached server-side for the lifetime of the login token. A server restart invalidates that cache. The JWT is kept in memory for API calls and in the current tab's `sessionStorage` to survive refreshes; the session expires on backend token expiration or after one hour of inactivity.

## Run React

Start the MVC project in Visual Studio with its `https` launch profile (`https://localhost:7251`), then from the `VR10` folder run:

```sh
npm ci
npm run dev
```

Open http://localhost:5173. The local `.env.local` routes React API calls through Vite's `/mvc` proxy to the local MVC API, so no remote API URL or CORS change is needed for local development. The Vite proxy is development-only; production hosting still needs a configured API URL and matching CORS policy.

```sh
npm run build
npm test
```

`dist/` is included as a production build. Deploy its contents to your frontend host with SPA fallback to index.html. Do not deploy the backend source directory as public frontend content. The configured Vite proxy is for local development only.

## Corrected behavior

- AppLogin preserves `companyMenus`, `defaultCompanyCode` and normalized menu fields.
- Every non-empty database `REACT_PAGE_NAME` is resolved to its registered React component route, including legacy spelling differences and nested action names; page-level menu permission checks use the resolved component metadata.
- Company selection reads the supplied camelCase envelope containing a JSON-string `data` array.
- The selected company's permitted menu is passed to every page and the navigation.
- Project Details receives menu ID 20 permissions, loads metadata/list with the selected cpCode, supports add/edit and retains existing images on edits.
- Plot Details receives menu ID 18 permissions, loads company-scoped plot data, supports filtering, sorting, search, pagination, add/edit and sold-buyer detail lookup.
- All Companies (0) supports menu-authorized, read-only report views. Report write actions are disabled and backend edit requests reject company code 0; Project Details, Plot Details and CRUD-only pages still require a specific company.
- Changing company remounts the current page, clearing old forms and filter state.
- Failed project requests expose Retry; 401 returns to login.
- Dashboard uses new JWT endpoints and the same stored-procedure modes as the supplied MVC dashboard. It does not call MVC cookie endpoints or Project Details endpoints.
- Server-side menu API requests check the selected company's menu permissions. Company code 0 is accepted only for view requests, except Project Details (menu ID 20), which requires a positive code; saves require edit permission.

## API requests

All requests except AppLogin and HealthCheck require `Authorization: Bearer <token>`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /ReactWebAPI/AppLogin | Form fields username, mpwd |
| GET | /ReactWebAPI/getUserCompaniesDetails | Authorized companies |
| GET | /ReactWebAPI/GetDashboardPageData?cpCode=1 | Dashboard project/executive selectors |
| GET | /ReactWebAPI/GetDashboardData?cpCode=1&projectCode=0&executiveCode=0&period=CurrentYear | Business and plot charts |
| GET | /ReactWebAPI/GetProjectPageData?cpCode=1 | Branches, banks, next project code |
| GET | /ReactWebAPI/GetProjectDetails?cpCode=1 | Project list |
| GET | /ReactWebAPI/GetProjectBySrno?cpCode=1&srno=9 | Existing project for editing |
| POST | /ReactWebAPI/SaveProject | Multipart project fields and optional replacement img1 |
| GET | /ReactWebAPI/GetPlotPageData?cpCode=1 | Authorized project selector for Plot Details |
| GET | /ReactWebAPI/GetPlotData?cpCode=1&projectCode=24&type=TOTAL_PLOTS | Company-scoped plot list and counts |
| GET | /ReactWebAPI/GetPlotBySrno?cpCode=1&projectCode=24&srno=81 | Existing plot for editing |
| POST | /ReactWebAPI/SavePlot | Multipart plot fields |
| GET | /ReactWebAPI/GetSoldPlotHover?cpCode=1&projectCode=24&srno=81 | Sold-plot buyer details |

Use postman/VR10_ReactWebAPI.postman_collection.json. Set username and password locally; no credentials are included. AppLogin stores token and a positive company code for subsequent requests.

## Validation and remaining verification

- React production build passed.
- .NET 10 Release build passed with 0 errors; existing project warnings remain.
- Mocked React integration tests cover login/menu propagation and request isolation, project edits and permissions, Plot Details project-scoped reads and saves, All Companies guard, retry and expired-token logout.
- Backend permission checks cover allowed view/edit, denied edit, denied other company/page, valid all-company dashboard, invalid all-company project and missing cache token.
- Live HealthCheck returned 200. Companies/project endpoints returned 401 without credentials, as expected.
- No real authenticated database reads or writes were performed. No test account was supplied. Live add/edit, image upload, bank scoping and chart results require verification after publishing.
- Existing SQL assumptions are preserved: ACTIVE_BANK_LIST needs CPCODE for non-master users; project list/edit results need CPCODE for company isolation. The supplied sample bank data has no CPCODE, so a non-master account will still receive the existing backend error until that stored-procedure result includes company ownership. Do not bypass that check.

Earlier README/migration files are retained as historical notes; this file describes VR10.
