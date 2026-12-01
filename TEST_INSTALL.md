# TEST INSTALLATION WITH DEMO DATA

For final testing and verification on a new computer **before** real use. One double-click builds the program and creates a separate test installation full of demo data (3 ships, 7 commands, locations, equipment, labels and a survey, 9 defects, a repair case, work orders, planned maintenance, a meter, parts and stock movements). Every screen can then be tried without a hub, a package file or a network.

The test data lives in its own folder, **`data-test`**. The real data folder, `data`, is never touched, so the same computer can later become a real hub or ship (see [When testing is finished](#when-testing-is-finished)).

## Windows: three files to double-click

| File | What it does |
|---|---|
| `INSTALL-TEST.bat` | First time: checks Node.js, downloads the parts, builds the program, creates the test hub and loads the demo data, then starts it and opens the browser. Takes 5–15 minutes. Safe to run again: existing test data is kept. |
| `START-TEST.bat` | Every later time: starts the test installation and opens the browser. Close the window to stop it. |
| `RESET-TEST.bat` | Throws the test data away and loads fresh demo data (no rebuild). Use it to start a test round again from a known state. |
| `START-NETWORK.bat` | Starts it so that **other computers on the network** can use it too, and shows the address to type on them (for example `http://192.168.1.25:8080`). The first time it offers to open the port in the Windows firewall (needs administrator approval). Uses the real installation (`data`) if there is one, otherwise the test one. |
| `UPDATE.bat` | Updates the program to the newest version later: backs up first, gets the new code, builds, applies the database changes. Close the CMMS first. See [OPERATIONS.md §7](OPERATIONS.md#7-upgrade). |

### Steps

1. **Install Node.js 22** (once): the file ending in `-x64.msi` from https://nodejs.org/dist/latest-v22.x/ (22.23.4 or a later 22.x, not 23 or 24). Click **Next** through it, then **restart the computer**. (On the USB route the installer is on the drive.)
2. **Get the program**: download https://github.com/nuwan1991/ship-cmms/archive/refs/heads/master.zip, extract it to `C:\` and rename the folder to `C:\ship-cmms`. No internet on this computer? Copy the already-built folder from the HQ USB drive instead ([SHIP_INSTALL.md](SHIP_INSTALL.md) A1–A8): the script sees it is built and skips the download.
3. **Double-click `C:\ship-cmms\INSTALL-TEST.bat`.** If Windows shows "Windows protected your PC", choose **More info > Run anyway**. Wait until the green box **TEST INSTALLATION READY** appears; the browser opens by itself.
4. **Sign in** at `http://localhost:8080`:
   - User: `admin`
   - Password: `Demo#Ship2026`
5. Work through the [checklist](#verification-checklist) below. Keep the black window open while testing.

Each step is written to `install-test.log` in the program folder. If something fails, the window says **FAILED** and what to do; send the window photo and that log file to HQ.

### If the download fails

| What you see | What to do |
|---|---|
| `gyp ERR! find VS` / "Could not find any Visual Studio installation" | Harmless with this script: it does not compile the database part (it comes ready-made). Get the latest `tools\install-test.ps1` if you still see it. |
| `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, "unable to verify the first certificate", `SELF_SIGNED_CERT_IN_CHAIN` | The computer does not trust the secure connection to the npm download site. The script already retries 3 times and trusts the Windows certificate store. Check the date and time, run Windows Update (very old Windows 10 versions lack current certificates), then double-click `INSTALL-TEST.bat` again. Behind a company proxy or antivirus that inspects HTTPS, ask IT for its root certificate and run `npm config set cafile C:\path\to\root.cer`. Never turn certificate checking off. Or use the already-built folder from the HQ USB drive: no download needed. |

### Options (PowerShell)

Open PowerShell in `C:\ship-cmms` and run, for example:
```
powershell -ExecutionPolicy Bypass -File tools\install-test.ps1 -Port 8090 -Password "Another#Pass1"
```
`-Reset` (fresh demo data), `-SkipBuild` (do not download or build again), `-Rebuild` (download and build even when already built, e.g. after a new version), `-NoStart` (do not start at the end), `-Port`, `-Password` (10+ characters, must not contain `admin`).

## Linux or macOS

```bash
tools/install-test.sh
```
Same steps; `--reset`, `--skip-build`, `--no-start`; port and password through `CMMS_PORT` and `TEST_PASSWORD`. Start again later with `CMMS_DATA_DIR=data-test npm start`.

## By hand (the same thing the script does)

```
$env:CMMS_DATA_DIR = "C:\ship-cmms\data-test"
npm ci
npm run web:install
npm run web:build
npm run build:server
npm run ops -- check
npm run ops -- setup --kind hub --code TEST --name "Test Fleet HQ" --admin admin --password "Demo#Ship2026"
npm run seed:demo-org
npm run asset-tags -- setup
npm run label-numbers -- setup
npm run work-numbers -- setup
npm run store-numbers -- setup
npm run seed:demo-assets
npm run seed:demo-survey
npm run seed:demo-work
npm run seed:demo-pm
npm run seed:demo-stores
npm run ops -- integrity
npm start
```
The order matters: organization first, then the number setup commands (optional since D78; they also load the defect categories), then assets, survey, work, planned maintenance and stores.

## Verification checklist

Tick each line. Write `TEST` in the title of anything you create.

| ✔ | Check | Where | Expected |
|---|---|---|---|
| ☐ | Signed in as `admin` | `http://localhost:8080` | Top bar: *Installation: Test Fleet HQ (TEST)* |
| ☐ | Fleet picture | **Reports > Fleet status** | 3 ships (P101, P102, A201): one operational, one semi-operational, one non-operational; open defects by category |
| ☐ | Organization | **Organization** | Demo commands A–G, the 3 ships, their locations |
| ☐ | Equipment | **Assets > Asset register** | Demo assets with tag numbers |
| ☐ | Labels and survey | **Labels and surveys** | A survey with items, labels with QR codes; print one label |
| ☐ | Defects | **Maintenance work > Defects** | 9 demo defects; create a TEST defect, then raise a work order from it and close it |
| ☐ | Planned maintenance | **Planned maintenance** | 2 plans, a meter with readings, a due work order; enter a meter reading |
| ☐ | Stores | **Parts and stores** | 3 parts, stock movements, a transfer; issue one part to a work order |
| ☐ | Office | **Office** | Register a TEST letter, a task and today's attendance (no demo data here; enter your own) |
| ☐ | Docking | **Docking** | Add a dock and a TEST docking for a demo ship; fill in the ship's class and check the requirement list |
| ☐ | Users and roles | **Identity & authority** | Create a second user with a limited role, sign in as that user, confirm restricted screens are hidden |
| ☐ | Excel | **Excel** | Export a list, change a row, import it back |
| ☐ | Reports | **Reports > Reports** | Open each report; print or save one as PDF |
| ☐ | Backup | **Operations > Backups** | *Back up now*, then *Verify*: OK |
| ☐ | Health | **Operations > System health** and **Data checks** | No red warnings; data checks find no errors |
| ☐ | Restart | Close the window, double-click `START-TEST.bat` | Everything entered is still there |
| ☐ | Reset | `RESET-TEST.bat` | TEST records gone, demo data back |

To also test synchronization between a hub and a ship on this one computer, follow [OPERATIONS.md](OPERATIONS.md) section 10 with the test hub on port 8080 and the ship in `data-ship` on port 8081.

Problems or remarks: ______________________________________________

## When testing is finished

1. Stop the program (close the window).
2. Delete the folder `C:\ship-cmms\data-test` (test data only).
3. Install for real from the same folder, without rebuilding:
   - **Ship:** [SHIP_INSTALL.md](SHIP_INSTALL.md) from step G6 (or B4): join the hub with the package file. Never run `setup` on a ship.
   - **Hub:** [OPERATIONS.md](OPERATIONS.md) section 2, the `ops -- setup` line only, and section 3 **without** `seed:demo-org`.

Demo data must never reach a real hub or ship: it is only ever written into `data-test`, which is not copied to USB drives (SHIP_INSTALL A7 excludes `data-…` folders) and not stored in git.
