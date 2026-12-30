# Integrated motion library

The [pinned source](https://github.com/majedphotos/video-ad-editor/tree/f50b8d4d69a84e27b5a124baa59d2e3f87ec7f2c) is version 6.15.0, commit f50b8d4d69a84e27b5a124baa59d2e3f87ec7f2c. The archive stores every tracked file in that revision, including hidden files, the packaged release, original instructions, previews, licenses and examples. No upstream files were edited. Git history, private user profiles, service credentials, outside downloads and optional runtime installations are outside the archive.

[Inventory](upstream/inventory.json) records the archive SHA-256, revision and Git object ID, size and mode for each of the 419 files. The [license](upstream/LICENSE) accompanies the archive. Run `node video.mjs audit` for an offline comparison of the archive to the pinned inventory. This audits completeness. It cannot certify every external integration or prove that this was the exact version installed in an earlier environment.

## Working with existing projects

Use `node video.mjs new DIR` to start a new project. Open any existing project directly with the same commands.

```sh
node video.mjs check DIR
node video.mjs preview DIR
node video.mjs draft DIR
node video.mjs render DIR
node video.mjs verify DIR
```

Video Maker detects scene declarations in project.json. For these projects, the authored timeline.json takes priority, followed by explicit scene start and end times. If placement is still needed, the bundled timeline scheduler runs in scratch space using recorded word timings. Review the timeline again after changing a recording. A saved timeline takes precedence until you update it. An existing vo/vo_full.wav is used when available, otherwise individual line recordings are placed on the saved clock. An explicit audio track marked role voice overrides automatic voice selection.

Scene modules keep their own setup, Three.js objects, stage, transition functions, blur and post-processing. The same renderer handles previews, covers, video, audio, SRT, contact sheets and QC. For these projects, review.html downloads scene-edits.json. Place it next to project.json to adjust picture timing, transitions and subtitles. The editor keeps scene code and speech unchanged. For projects with an ordinary script.json, review.html continues to download script.json.

## Discover the tools

```sh
node video.mjs moves
node video.mjs moves plan --title "Study" --dry --style none
node video.mjs styles
node video.mjs library
node video.mjs tools
```

The library command prints the local video-ad-editor directory. Its motion/ENGINE-API.md describes the kit object, and references/moves.md covers the FX functions. The standard renderer loads the bundled code using a private browser origin. Three.js and Rapier are local. It never loads a personal style profile. The initial extraction checks every file against the pinned inventory. The cache is disposable.

For a specialized tool use `node video.mjs tool scripts/35_moves.py list` or another path shown by tools. Scripts use their original arguments and may have additional system dependencies, user profiles or network services. Review their instructions first. The legacy original subcommands are retained for existing automations and exact reproduction of the standalone upstream CLI. They are unnecessary for normal editing. Use `node video.mjs original extract NEW_DIR` to recover an independent audited source copy. All paths below are relative to that source root.

| Area | In the extracted tree |
| --- | --- |
| General editing and shot selection | video-ad-editor/SKILL.md and video-ad-editor/references/script-map.md |
| Motion, 3D, scene API, timeline, audio and previews | motion-video/SKILL.md and video-ad-editor/motion/ENGINE-API.md |
| Motion library, 112 entries | video-ad-editor/motion/moves/catalog.json and moves/index.html |
| 19 style options | video-ad-editor/motion/styles/catalog.json |
| Camera, device and one-take examples | video-ad-editor/motion/examples/ |
| Montage, podcasts, film, thumbnails and review | montage-video/, podcast-video/, film-video/, thumbnail-video/ and review-video/ |
| Source editing, captions, sound effects, export, studio and checks | video-ad-editor/scripts/, video-ad-editor/sfx/ and video-ad-editor/studio/ |
