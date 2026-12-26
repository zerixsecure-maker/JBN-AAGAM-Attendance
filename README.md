# JBN Aagam Goregaon – Attendance app

A web app on top of the group's attendance Google Sheet. The **Google Sheet is the only database**:
everything you do in the app is written straight into the sheet, and edits made in the sheet show up in the app on the next refresh.

- **Dashboard**: RED / WARNING / SAFE for the last 6 months up to any date you pick, who is at risk at the next meeting, attendance per meeting, and every member's history.
- **Attendance**: one card per meeting date. Open a date to mark each member P / A / S / M / SO / CC (with substitute name and remark), or use **Select all** and mark many at once. Nothing is written until you press **Save to sheet**.
- **Members**: see the full list, add a new member, remove a member (kept as "Removed" so their history stays), or restore them.

There is no login: anyone with the link can view and edit. Share the link only with trusted people.

## What the app writes in the sheet

| Action | Cells written |
|---|---|
| Mark attendance | the meeting tab (e.g. `14 Nov 26`), columns C (status), D (substitute name), E (remark) |
| Add member | `Members` tab, first empty row: Sr, Name, `Active` |
| Remove / restore | `Members` tab, column C: `Removed` / `Active` |

It never deletes rows, renames tabs or touches formulas. All zone counts in the sheet keep working through its own formulas.
Text is written as plain text, so it can never turn into a formula. If two people save the same member's mark for the same meeting, the second save is refused for that member and the app shows the latest value.

The zone rules are the same as the sheet's Dashboard: RED at 3 effective absences; WARNING at 2 effective absences, 2 substitutes, or 5 absences + substitutes; every substitute beyond 3 counts as an absence; M, SO and CC never count.

## 1. Prepare the sheet (once)

The original workbook only had room for 60 names, and its Dashboard was fixed to the first 56 rows. The prepared version:
- has room for 150 members on Members, every meeting tab and the Register (same formulas, just more rows);
- shows all members in one Dashboard list, where "Removed" members show **Left group** and are not counted;
- counts "Not marked" only for real members.

All existing marks, dates and rules are unchanged.

Use the prepared file `attendance tracker app-ready.xlsx` (or make one with `python3 scripts/prepare_sheet.py "your export.xlsx" "app-ready.xlsx"`):
1. Upload it to Google Drive and open it with Google Sheets, then **File → Save as Google Sheets**. That Google Sheet is now the live sheet.
2. Keep the old Excel file as a backup, but stop editing it.
3. Copy the sheet's ID from its URL: `docs.google.com/spreadsheets/d/<THIS PART>/edit`.

## 2. Give the app access to the sheet (Google Cloud, free)

1. Go to <https://console.cloud.google.com>, create a project (e.g. "JBN Attendance").
2. **APIs & Services → Library** → enable **Google Sheets API**.
3. **IAM & Admin → Service Accounts → Create service account** (any name). Skip the optional role steps.
4. Open the service account → **Keys → Add key → Create new key → JSON**. A file downloads. Keep it private.
5. In the Google Sheet, click **Share** and add the service account's email (ends in `iam.gserviceaccount.com`) as **Editor**.

## 3. Deploy on Vercel

1. Make this GitHub repository **private** (Settings → General → Danger zone → Change visibility).
2. On <https://vercel.com>, **Add New → Project** → import this repository.
3. Add these **Environment Variables** (from the JSON key file):
   - `GOOGLE_SHEET_ID` – the ID from step 1
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL` – `client_email`
   - `GOOGLE_PRIVATE_KEY` – `private_key`, pasted exactly as it is (with the `-----BEGIN PRIVATE KEY-----` line and the `\n` characters)
4. Deploy, open the link, and check the Dashboard numbers match the sheet's Dashboard tab.

**Try it on a test copy first (recommended):** make a copy of the live sheet (File → Make a copy), share it with the service account, and set `GOOGLE_SHEET_ID` to the copy's ID for a Preview deployment. Test there, then point Production at the live sheet.

## Local development

```bash
npm install
python3 scripts/seed_from_xlsx.py "attendance tracker app-ready.xlsx" dev-data/sheet.json
DATA_FILE=dev-data/sheet.json npm run dev     # uses the local JSON file, never Google
npm test
```
`dev-data/` is git-ignored so member names never go to GitHub.

## Limits

- 150 member rows. Meetings run until 27 Mar 2027 (35 meeting tabs). For new dates, add tabs in the sheet with the same layout and extend the Register; the app picks them up from the Register's date row.
- Adding a member needs the prepared sheet. On an unprepared sheet the app refuses and points here.
