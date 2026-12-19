# Windows desktop packaging

The existing React/Vite frontend is embedded by default. The browser PWA remains
available from the normal web deployment.

## Prerequisites

Install Rust with the Windows MSVC toolchain, Visual Studio C++ Build Tools
with the Windows SDK, and Microsoft Edge WebView2 Runtime. See the
[Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/).

## Build

From `frontend/` on Windows

```powershell
npm ci
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api"
npm run tauri:build
```

Set the API URL to the deployed backend before building the embedded frontend.
The desktop wrapper does not bundle the Express server or PostgreSQL.
The NSIS executable and MSI are written under
`src-tauri/target/release/bundle/nsis/` and `src-tauri/target/release/bundle/msi/`.

To load an already hosted web app instead, set `NEXT_PUBLIC_APP_URL` in
PowerShell to its URL before running the same build command. This mode requires a network
connection and uses the hosted app's configuration.

For local desktop development, run `npm run desktop:dev` with the backend
running. To regenerate the shared brand icons, run `npm run icons`.
`desktop:build` remains available as an alias for `tauri:build`.
