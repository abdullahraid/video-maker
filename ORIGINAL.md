# Original editor compatibility

The [pinned source](https://github.com/majedphotos/video-ad-editor/tree/f50b8d4d69a84e27b5a124baa59d2e3f87ec7f2c) is version 6.15.0, commit f50b8d4d69a84e27b5a124baa59d2e3f87ec7f2c. The archive stores every tracked file in that revision, including hidden files, the packaged release, original instructions, previews, licenses and examples. No upstream files were edited. Git history, private user profiles, service credentials, outside downloads and optional runtime installations are outside the archive.

[Inventory](upstream/inventory.json) records the archive SHA-256, revision and Git object ID, size and mode for each of the 419 files. The [license](upstream/LICENSE) accompanies the archive. Run `node video.mjs original verify` for an offline comparison of the archive to the pinned inventory. This audits completeness. It cannot certify every external integration or prove that this was the exact version installed in an earlier environment.

## Choose a workflow

Use `node video.mjs new DIR` for the lightweight renderer, recorded footage and project-specific Canvas code. Use `node video.mjs original new DIR` for the full upstream motion API and its project.json scene declarations. These two formats have separate commands. An existing upstream project can be used directly with the original commands. Keep source media and versions in your own project folder.

```sh
node video.mjs original verify
node video.mjs original list
node video.mjs original new projects/study
node video.mjs original moves list
node video.mjs original moves plan --title "Study" --dry --style none
node video.mjs original timeline projects/study
node video.mjs original render projects/study preview 0.25 1.5 2.75 --safe
node video.mjs original render projects/study range 1 2 --scale 0.5
node video.mjs original render projects/study all --fresh
```

The original motion engine uses Puppeteer and Chrome. Set CHROME to the browser executable if needed. The Python timeline requires NumPy. For recorded speech, align a reviewed take using the original voice tool or supply vo/words.json and its WAV files. For an audio pass on a prepared original project use `node video.mjs original audio projects/study --no-bed`. This engine has its own sound options. Check the original documentation for input requirements before using them.

The original transition object belongs to the incoming entry in project.json scenes. For example, add `"transition":{"type":"wipe","dir":"up","dur":0.5,"bar":0}` and run timeline again. Use the original renderer for exact original behavior. The lightweight editor provides separate implementations of the ten transition types. Its script format, timing, easing and options differ.

## Everything in the snapshot

`node video.mjs original path` prepares a disposable working copy under build/original and prints its path. Keep your work outside it. Run `node video.mjs original extract NEW_DIR` to obtain a separate audited copy. The archive is preserved even if the working copy changes. The working implementation uses the source release, with its own defaults, cache, profile logic and optional services. It is never loaded automatically by the lightweight renderer.

| Area | In the extracted tree |
| --- | --- |
| General editing and shot selection | video-ad-editor/SKILL.md and video-ad-editor/references/script-map.md |
| Motion, 3D, scene API, timeline, audio and previews | motion-video/SKILL.md and video-ad-editor/motion/ENGINE-API.md |
| Motion library, 112 entries | video-ad-editor/motion/moves/catalog.json and moves/index.html |
| 19 style options | video-ad-editor/motion/styles/catalog.json |
| Camera, device and one-take examples | video-ad-editor/motion/examples/ |
| Montage, podcasts, film, thumbnails and review | montage-video/, podcast-video/, film-video/, thumbnail-video/ and review-video/ |
| Source editing, captions, sound effects, export, studio and checks | video-ad-editor/scripts/, video-ad-editor/sfx/ and video-ad-editor/studio/ |

To invoke an individual upstream tool use a path relative to the extracted video-ad-editor directory. For example `node video.mjs original run scripts/35_moves.py list`. To inspect the API, read the files inside the folder printed by original path. Original host integration files and provider-specific instructions are historical source material. They are unnecessary for local rendering. No original setup script is run automatically. Some tools require their own dependencies, system software, models, API credentials or network access. Read the relevant instructions before using those tools. A preserved tool can have side effects such as changing its own profile or opening a local server.

For a new project, record identity and direction in BRIEF.md. Set its own palette, fonts, media, timing and scene code. Choose any optional techniques on their merits. Keep the starter and shared engine free of project-specific design.
