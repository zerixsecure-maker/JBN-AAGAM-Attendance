# JBN Aagam Goregaon – Attendance dashboard

A web app for the M-Com, built on the group's attendance sheet in Google Drive.

- **Dashboard**: who is RED / WARNING / SAFE, for the rolling 6 months up to any date or for a custom date range. It also shows who is at risk at the next meeting, attendance per meeting, and each member's history.
- **Send zone warnings** (on the dashboard): select members in the red or warning zone, one at a time or all at once, preview, and send. Each person gets their own email with their name and their numbers. Every send is logged.
- **Members**: the full active and former list, with each member's email address.
- **Settings**: the warning and red message (subject and text), the sender name, the reply-to address and the signature.

There is no login. Anyone with the link can view and send, so share it only with M-Com members.

## The attendance sheet is never changed

The app only **reads** the attendance file. It downloads the latest version from Drive (cached for 30 seconds, plus a **Refresh** button). It works with the Excel file as it is, or with a Google Sheet. Keep marking attendance and adding or removing members in the sheet, as now.

Things the app needs to store (emails, message settings, mail log) go in a **separate, empty Google Sheet**, the "app data sheet". The app creates its tabs (`Emails`, `Settings`, `Mail Log`) there by itself.

Zone rules are the same as the sheet's Dashboard. RED is 3 effective absences. WARNING is 2 effective absences, 2 substitutes, or 5 absences and substitutes together. Every substitute beyond 3 counts as an absence. M, SO and CC never count. Members marked "Removed" are left out.

## Setup

### 1. Google service account (free)
1. <https://console.cloud.google.com> → create a project.
2. **APIs & Services → Library**: enable **Google Drive API** and **Google Sheets API**.
3. **IAM & Admin → Service Accounts → Create service account**, then **Keys → Add key → JSON**. Keep the downloaded file private.

### 2. Share the files with the service account (its email ends in `iam.gserviceaccount.com`)
- **Attendance file**: share as **Viewer**. Its ID is in its link: `docs.google.com/spreadsheets/d/<ID>/edit`.
- **App data sheet**: create a new, empty Google Sheet (e.g. "JBN Attendance – app data"), share it as **Editor**, and copy its ID.

### 3. Email (Gmail)
1. On the Google account that will send the mails, turn on 2-Step Verification.
2. Go to <https://myaccount.google.com/apppasswords> and create an app password.
3. Use that account's address as `SMTP_USER` and the 16-character app password as `SMTP_PASS`.

Gmail allows about 500 mails a day (2,000 on Google Workspace). Optional: set `SEND_PIN` so a PIN must be typed before sending.

### 4. Vercel
1. Make this GitHub repository **private**.
2. On Vercel, **Add New → Project** → import this repository.
3. Add the environment variables from `.env.example`: `ATTENDANCE_FILE_ID`, `APP_DATA_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` (paste `private_key` exactly as it appears), `SMTP_USER`, `SMTP_PASS`.
4. Deploy. Check that the numbers match the sheet's Dashboard, add a few emails on the Members page, and use **Settings → Send me a test**.

## Local development

```bash
npm install
# a downloaded copy of the attendance file; emails/settings in a local JSON file; no real emails sent
ATTENDANCE_XLSX=dev-data/live.xlsx APP_DATA_FILE=dev-data/app.json MAIL_DRY_RUN=1 npm run dev
npm test
```
`dev-data/` is git-ignored, so member names and emails never go to GitHub.

## Notes

- The app expects the sheet's current layout: the `Members` tab (names in column B, rows 4–153), the `Register` date row, and meeting tabs named like `14 Nov 26`.
- Emails are linked to the member's name. If a name is changed in the sheet, add the email again for the new name.
