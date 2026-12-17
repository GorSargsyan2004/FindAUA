# Start FindAUA on Windows (v7.2)

No internet connection, `npm install`, npm registry, Sharp DLL, or build process is required to start FindAUA **after Node.js is installed**.

1. Install Node.js version **22.13.0 or newer** from the official Node.js site.
2. **Extract** the ZIP completely. Open the extracted `FindAUA` folder.
3. Double-click `START_FINDAUA.bat` (Windows Batch File).
4. Open http://localhost:5173 once the console says FindAUA running.
5. Leave the black console window open while using the site. Close it or press Ctrl+C to stop.

If you see a window flash and disappear (or it opens through PowerShell), use this reliable method:

1. Open the folder containing `server.mjs` in File Explorer.
2. Click the path/address bar, type `cmd`, press Enter.
3. In the Command Prompt window, type `node --version` and press Enter. It should show v22.13.0 or later.
4. Type `node server.mjs`, press Enter. The window will remain open and display any startup errors.
5. If Node reports port 5173 already in use, another FindAUA server may already be running. Open http://localhost:5173 before closing any processes.

**Important:** Do not double-click `server.mjs` or use `npm ci`. Those do not start the site in the intended way.

Local signup may be in format-only pilot mode or disabled depending on environment. Production deployment defaults to closed until verified email service is configured. For VPS instructions see `LAUNCH_RUNBOOK.md`.
