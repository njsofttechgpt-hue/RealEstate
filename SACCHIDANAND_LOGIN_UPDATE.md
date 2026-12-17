# VR02 Sacchidanand login and branding update

- Existing MVC C# controllers, action methods, DAL, SQL, and ASP.NET authentication code are **untouched**.
- Default route opens Sacchidanand login until a successful response has been returned.
- Form posts `username`, `mpwd`, `txtotp` to `/Login/AppLogin` using URL-encoded form data, with browser cookies (`credentials: include`).
- The login action name `AppLogin` was provided after the older uploaded MVC ZIP, which contains `LoginController.Login` instead. If your test controller route differs, change `VITE_LOGIN_PATH` in `.env`.
- Default API base URL is configured in `.env` as `VITE_URL=https://idcard.njsofttech.in`. The Vite `/mvc` proxy is an optional fallback if credentialed cross-origin requests are blocked by the browser.
- Profile fields (name/uname/ttype) are held in sessionStorage for display only. Passwords and tokens are **never** stored in browser storage.
- Backend must retain authorization on protected action methods. A React login screen and sessionStorage cannot enforce server-side access control.
- On first open, run `npm install` then `npm run dev`, visit `http://localhost:5173/` and enter valid test credentials.
- To change the API server, edit `VITE_URL` in `.env` and restart Vite. For localhost proxy fallback, set `VITE_URL=/mvc`; Vite `server.proxy` is development-only.
- Full authenticated login and data calls have not been exercised against the test server. Verify the actual URL and login flow in your environment.
