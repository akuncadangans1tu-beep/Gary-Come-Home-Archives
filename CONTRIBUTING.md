# Submit a dub

Fandubs, newer dubs, alternate versions, and corrections can be proposed through the [dub submission form](https://github.com/akuncadangans1tu-beep/Gary-Come-Home-Archives/issues/new?template=submit-dub.yml).

A GitHub account is required. This is a moderated suggestion process, not a direct upload service. Completing the form creates a public GitHub issue; it does not add audio to the website automatically.

## What to include

- Language, region, and dialect, if applicable.
- Whether it is a fandub, official dub, alternate version, or replacement.
- Identifying details such as the release year, studio, or broadcaster. Say when something is unknown.
- An HTTPS download link to the audio. The maintainer must be able to access it without your password. Keep the link available until review is complete.
- Your preferred public credit, if any.
- Notes about editing, timestamps, other languages, and the final reaction and slap.
- An explanation of your permission or other applicable legal basis to distribute it.

Do not put passwords, private contact information, or confidential permission documents in an issue. Issues and links are public.

## Audio guidelines

- Include only the stated language's dialogue and lyrics. Disclose any language changes or overlap.
- For the same scene, include the slap immediately after “Huh?” or its equivalent and stop after it, before the next language begins. A short fade-out is fine.
- Avoid clipping, unnecessary effects, and excessive volume changes.
- Opus is preferred for the website. If you have a higher-quality original, link it rather than repeatedly transcoding a lossy recording.
- For a different scene or incomplete recording, clearly explain what is included and what is missing.

## Rights

You must have permission or another applicable legal basis to share the recording. Credit, online availability, or owning a copy alone does not establish redistribution rights. Making a fandub does not automatically clear rights to the script, music, or other underlying material.

No license to third-party material is granted by this repository. A submission is not a guarantee of acceptance.

## What happens next

The maintainer reviews the details, rights information, language, and audio boundaries. They may request changes, decline the submission, or accept it.

Accepted submissions must be added manually: place the approved audio in `audio/`, add a player and appropriate credit to `index.html`, then commit the changes. Use a distinct filename and label for each version so that newer or alternate dubs do not silently replace existing recordings.

GitHub Pages publishes the updated page after the repository's configured deployment completes. This submission setup contains no automatic publishing workflow or server-side upload handler.
