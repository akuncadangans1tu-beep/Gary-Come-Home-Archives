# Gary Come Home Archives — admin setup

This is a deployable, dependency-free browser client plus Supabase database/storage rules and a small playback Edge Function. It is **not connected to a live backend yet**.

After the one-time installation, you can add, edit, publish, unpublish, and remove catalog entries without committing routine content changes to GitHub. Your existing issue-based contributor form stays separate. There is no public upload service or public registration in this version.

## What is included

- `admin.html`: password sign-in, catalog search, separate dub versions, audio upload/replacement, lyrics/transcript editor, WebVTT editor/import, publish/unpublish, deletion, initial migration, metadata export.
- `index.html` + `catalog.js`: public catalog, on-demand playback, plain-text transcript display, synchronized subtitle lines, WebVTT download.
- `api.js`: REST API client, session refresh, safe text rendering helpers, WebVTT parsing.
- `config.js`: public project settings, deliberately blank.
- `import-existing.json`: metadata for the 35 separate clips. Korean broadcaster mapping remains unverified.
- `supabase/schema.sql`: tables, row-level security, admin membership check, private storage bucket and policies.
- `supabase/functions/audio-link/index.ts`: returns a playback URL only for a currently published recording.
- `supabase/config.toml`: public playback endpoint configuration.

No external JavaScript SDK, CDN, or build step is required. Serve the website over HTTPS, not by opening `file://` URLs.

## 1. Create your Supabase project

Create a project in your own Supabase account. Keep its database password private. Review current storage, bandwidth, function, and project limits for your plan; a free plan is not unlimited hosting.

The website uses the project's HTTPS URL and **public publishable key or legacy public anon key**. Neither of these grants administrator access by itself; database and storage policies enforce permissions.

**Never put a secret key, service-role key, database password, administrator password, or access token into GitHub, config.js, or a chat.** If you accidentally expose one, rotate it.

## 2. Create tables and private storage

Open the project's SQL Editor, paste `supabase/schema.sql`, and run it once.

This creates:

- `site_admins`: administrator UUIDs, managed only by the project owner.
- `dubs`: the catalog, lyrics, and subtitle text.
- `dub-audio`: a PRIVATE storage bucket, maximum 25,000,000 bytes per upload.

This is a fresh-install script, not a repeatable migration. Do not rerun it after it succeeds or drop tables to fix a browser configuration error. If it fails, inspect the error before changing an existing project. The script is wrapped in a transaction.

## 3. Create your administrator

1. In Authentication > Users, create your email/password user using the dashboard's user creation action. Confirm the email there or finish the required confirmation flow. No sign-up page is supplied.
2. Copy the actual user UUID from that user record.
3. In SQL Editor, run this after replacing the example value:

```sql
insert into public.site_admins (user_id)
values ('YOUR-REAL-AUTH-USER-UUID');
```

Only users explicitly in `site_admins` can manage catalog records or stored audio. Adding an `admin` property to browser JavaScript or user metadata grants no access.

4. In Authentication settings, **disable new user sign-ups** and disable anonymous sign-ins. This installation is for you only. Use a strong unique password. Password creation/recovery is managed through your Supabase project; a recovery page is not included.

If you create another ordinary test user to check security, do not add that user to `site_admins`.

## 4. Deploy the playback function

Install/use the official Supabase CLI on your own computer. From the extracted admin-system directory (which contains the `supabase/` directory):

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase secrets set ALLOWED_ORIGINS=https://akuncadangans1tu-beep.github.io
npx supabase functions deploy audio-link --no-verify-jwt
```

Replace `YOUR_PROJECT_REF` with your project's reference from its dashboard URL. Authenticate locally; do not send tokens here. CLI commands and dashboard wording may vary by Supabase version.

The function uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` inside Supabase's server environment. Hosted Supabase normally provides those reserved environment variables. Do not copy the service-role key into the frontend or repository. If the function reports missing configuration, inspect its server-side settings.

`verify_jwt = false` is intentional **only for `audio-link`**: anyone can listen to published recordings. The function itself validates the requested recording ID, checks that the record is published, and chooses its audio path server-side. It cannot sign an arbitrary path from a visitor's request. Administrator operations still require authentication and RLS authorization.

For a custom domain, add its origin to `ALLOWED_ORIGINS`, comma-separated. An origin contains only scheme, hostname, and optional port—never `/Gary-Come-Home-Archives/`. CORS is not authentication or rate limiting; the published catalog is public.

## 5. Configure and upload the website files

Edit `config.js` once:

```js
export const CONFIG = Object.freeze({
  supabaseUrl: "https://YOUR_PROJECT_REF.supabase.co",
  publicKey: "YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY",
});
```

From the package, add these files to your existing repository root:

```text
index.html          (replace the existing page)
admin.html
admin.js
catalog.js
api.js
config.js
import-existing.json
```

Keep your existing `audio/`, `MANIFEST.txt`, ZIP, contribution guidelines, and `.github/ISSUE_TEMPLATE/submit-dub.yml`. The package has no audio and does not overwrite those files. Keep the backend files and setup instructions as your deployment source, but never add private credentials to them.

If Pages publishes from a folder or a different branch, put the frontend files in that publishing location. After committing, wait for the usual Pages deployment.

Admin page:

https://akuncadangans1tu-beep.github.io/Gary-Come-Home-Archives/admin.html

The admin page URL itself is not secret. Access is controlled by Supabase Auth and server-side policies.

## 6. Import your existing 35 recordings

1. Sign in on `admin.html` with your pre-created administrator.
2. Select **Import existing 35 entries**.
3. Open the public site and test playback.

The import adds database records that reference the existing public `audio/*.opus` URLs. It **does not upload, copy, check, or privatize audio**. Upload the corrected 35 files to GitHub first if you have not done so. Repeated imports skip existing deterministic IDs and do not intentionally overwrite edits.

A configured but empty database shows an empty catalog until you import or create records. The live catalog does not fall back to old static entries if the backend fails, because that could display an unpublished recording.

## 7. Normal administration

### Add a recording

Select Add a recording, complete the title/language/version, upload audio (or supply an HTTPS audio URL), add reviewed lyrics/subtitles if available, confirm distribution rights, and save. Leave Published unchecked to keep a draft. Uploading audio does not transcode, trim, transcribe, or validate its speech.

### Edit or replace a version

Select its title. Change the version/broadcaster only after verifying the identity. For Korean, do not assume Version 1 means EBS or Version 2 means Nickelodeon. Upload a replacement if needed, recheck subtitle timings, and save.

Uploaded filenames are randomized. Replacements save to a new object, update the catalog record, and then try to remove the old private object. If cleanup fails, the UI reports it. Storage and database operations are not a single atomic transaction; interrupted uploads can leave unreferenced objects. Review storage periodically.

### Add lyrics/subtitles

Lyrics are plain text. Subtitles use WebVTT, independently timed for each dub:

```vtt
WEBVTT

00:00.000 --> 00:02.500
A reviewed subtitle line.

00:02.500 --> 00:04.000
The next line.
```

Use the import button or paste text. Syntax checking is not a listening audit. Subtitle tags are stripped for the on-page text display; complex WebVTT styling is not supported. No lyrics are automatically generated or bundled.

### Unpublish

Use Unpublish to remove a saved record from the public catalog. Drafts remain available to the administrator.

Private playback links already issued can remain valid for **up to one hour**. People who already loaded a catalog can still see its text until they reload, and downloaded audio cannot be recalled. An old publicly hosted GitHub audio file remains accessible at its original URL unless you remove it there; Git history/caches may retain copies.

For future audio without a public permanent URL, upload through the admin page so it goes into private storage. Imported GitHub recordings are not made private by changing their database entry alone.

### Delete

Deletion requires typing `DELETE`. It removes the record, then attempts to delete its private storage object. It never deletes external/GitHub files. Take backups first.

### Back up

Export catalog metadata regularly. The JSON contains text and source references, including drafts, but not the audio. Keep independent audio backups and use your provider's database/storage backup facilities. The provided import button is for the 35-entry initial migration, not a general backup restoration tool.

## Security and limitations

- There is no public upload endpoint. The UI deliberately has no registration or public-submission backend.
- Public visitors can read published catalog text and obtain playback links for published recordings. RLS protects drafts and all write operations.
- The bucket must stay private. MIME/size restrictions are enforced in storage; this is not antivirus scanning or semantic audio verification.
- Sign-in credentials are entered into the browser's connection to your Supabase project, not stored in these files. Session tokens are held in tab-scoped session storage. Avoid shared computers, third-party scripts, and untrusted browser extensions; sign out when done. MFA is not implemented by this client.
- Admin text is rendered with `textContent`, not executed as HTML. Do not weaken the policies or add unreviewed script dependencies.
- There is no comprehensive audit trail, version history, automatic trash recovery, restore interface, or public registration in this starter system.
- The database is paginated by your project's API row limit (commonly 1,000). This small-archive starter lists one page; add pagination before exceeding that limit.
- The public playback function has no custom rate limiter. Monitor bandwidth/function usage and consider provider rate limits or a gateway if traffic grows. Origin checks do not prevent automated requests outside a browser.
- The ZIP is a static snapshot. New uploads do not automatically rebuild it, update the original manifest, or change GitHub files.
- Distributing official dubs or fandubs may require permission for underlying scripts, recordings, and music. A checkbox does not establish legal rights.

## Verification before using real content

Local automated tests exercise the client with a mocked API and test WebVTT parsing; they do not prove a live project's security. This package has not been deployed against your account.

Run these live checks before relying on it:

1. Without signing in, query the catalog: only published rows should be readable.
2. Attempt a REST insert/update/delete with just the public key: it must fail or affect no rows.
3. With a non-admin test user's access token, verify writes and private storage reads/uploads fail, and only published catalog rows are visible.
4. Verify an admin can save a draft and preview its private audio.
5. Confirm a fresh public browser cannot retrieve that draft through the catalog or `audio-link`, even with its UUID.
6. Publish it, confirm playback/subtitles, unpublish it, and confirm a new `audio-link` request is denied. Previously signed links remain valid until expiry.
7. Confirm the bucket has no public-access setting or unrelated permissive storage policies.
8. Test replacement and deletion with disposable files first, then export a metadata backup.

For local client tests, see `tests/README.md`.
