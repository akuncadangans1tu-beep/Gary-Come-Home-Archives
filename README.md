# Gary Come Home Archives — admin system

**Start with [SETUP.md](SETUP.md).** This is a deployment package, not an already activated service.

## Manage without routine GitHub edits

- Administrator-only sign-in.
- Add, search, edit, publish, unpublish, and delete recordings.
- Keep EBS/Nickelodeon or other dub variants as separate entries.
- Upload or replace private audio files (25 MB maximum per file).
- Edit plain-text lyrics and import/edit WebVTT subtitles.
- Show synchronized subtitle lines on the public site.
- Import metadata for the existing 35 scene clips.
- Download metadata backups.

The public site remains on GitHub Pages. Supabase provides authentication, database, private storage, and a playback function. There is no public registration or direct contributor upload service in this version; keep the existing GitHub issue form for suggestions.

## One-time setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` once.
3. Create your user in Supabase and add its actual UUID to `site_admins`; disable public sign-ups.
4. Deploy `supabase/functions/audio-link` as explained in SETUP.md.
5. Put only the public project URL and public publishable/anon key in `config.js`.
6. Upload the seven frontend files listed in SETUP.md to your Pages publishing location.
7. Sign in at `admin.html`, import the existing entries, and run the live permission checks.

**Do not share or commit passwords, secret/service-role keys, or personal access tokens.**

## Current verification status

- JavaScript syntax checks passed.
- Six subtitle/URL unit tests passed.
- Mocked browser integration tests passed, including upload/replacement request flows and non-admin rejection.
- Eight mocked playback-function tests passed.
- PostgreSQL schema syntax parsed successfully.
- Not deployed to or tested against your Supabase account. Actual RLS/storage/auth deployment checks remain your responsibility before live use.

## Important limits

Imported GitHub audio remains public at its original URL. New admin uploads go to private Supabase storage. Unpublishing blocks new playback links but existing signed links can last up to an hour; downloaded files cannot be recalled. The ZIP and original source manifest do not rebuild automatically. Keep backups and monitor provider quotas. Full details and limitations are in SETUP.md.

This package contains no audio, credentials, generated lyrics, or service keys.
