# Multilingual Audio Clips

A collection of **30 language-specific audio files** from a multilingual compilation of the *SpongeBob SquarePants* “Gary Come Home” scene.

The audio is packaged as a **19.59 MB ZIP** containing only `.opus` files—one file per detected language. Where the compilation contains multiple versions in the same language, those versions are combined in source order.

## Download

Download [`language_audios_under_25MB.zip`](language_audios_under_25MB.zip), then extract it to access the individual audio files.

## Languages

Arabic, Bulgarian, Croatian, Czech, Danish, Dutch, English, Finnish, German, Hebrew, Hungarian, Icelandic, Irish, Japanese, Kazakh, Korean, Māori, Norwegian, Persian, Polish, Portuguese, Romanian, Serbian, Slovenian, Spanish, Swedish, Thai, Turkish, Ukrainian, and Vietnamese.

## Audio format

| Property | Value |
| --- | --- |
| Codec / container | Opus in Ogg (`.opus`) |
| Bitrate mode | Variable bitrate (VBR) |
| Target bitrate | 48 kbps |
| Channels | Stereo |
| Files | 30 |
| ZIP size | 19,586,202 bytes |

VBR adjusts the bitrate according to audio complexity; 48 kbps is the target, not a fixed bitrate. The Opus files were transcoded from MP3 excerpts, so this is a lossy conversion rather than a lossless archive.

## Editing and verification

- The clips were assembled from **35 scene versions** and grouped by language.
- Each scene excerpt retains the slap immediately following “Huh?” or its equivalent, then ends with a short **30 ms fade-out** before the following language’s dialogue.
- Background music and nonverbal sound effects are retained; these are not isolated vocal tracks.
- Ending boundaries were reviewed using waveforms, spectrograms, repeated sound-effect matching, and ASR-assisted checks. This was not a human listening audit, and language labels may contain identification errors.
- Every final Opus file was decoded successfully during verification.
- The downloaded source audio was not modified.

## Playback

Extract the ZIP and open the `.opus` files in an Opus-compatible player, such as VLC. Playback support varies by browser and device.

## Source

The clips were derived from this supplied recording:

https://files.catbox.moe/za174x.mp3

The hosting link is a source reference, not a statement of ownership or permission to redistribute.

## Rights and licensing

The underlying audio contains third-party copyrighted material. No ownership of that material is claimed, and this repository does **not** grant a license to it. Editing or converting the audio does not change its copyright status. Upload, distribute, or reuse the files only where you have permission or another applicable legal basis.
