# Video Maker

A local editor for scripted animation, recorded footage and mixed-media work. Use it from the terminal or give [the workflow](SKILL.md) to a collaborator. No account, plugin, hosted model or API key is required. One set of commands handles new projects and existing scene-based projects. Every project can use the bundled [motion toolkit](ORIGINAL.md), including 3D, physics, the move catalogue and timed sound effects. Chromium draws the frames. FFmpeg assembles, mixes and verifies the delivery.

## Ask for a video

Open this folder in an assistant with file and terminal access and ask in ordinary language. For example, “Make a 20-second landscape video showing how to fold a paper airplane. Use animated diagrams and no narration.”

[AGENTS.md](AGENTS.md) and editor instruction files point to one [production workflow](SKILL.md). The assistant interprets the request, develops a project-specific design, checks sources and rights, writes the script, obtains any authorized narration, builds the scenes, runs the tools and reviews the result. It can start with just a topic. It should ask only when a necessary decision, permission or asset is missing.

Some hosts do not load repository instructions automatically. In that case, add “Read the root SKILL.md and follow it end to end” to the request. You can also print the guide with `node video.mjs workflow` before installing dependencies. An assistant without file access, command execution or audiovisual inspection can only do the parts its host supports. The CLI itself has no model or speech service built in.

## First project

Use Node.js 20+, npm, tar, FFmpeg with libx264 and ffprobe. For the complete workflow also install Python 3 with venv. On a new machine run these commands from this directory.

```sh
npm ci
npx playwright-core install chromium
python3 -m venv build/python
build/python/bin/python3 -m pip install numpy scipy
npm run doctor
node video.mjs audit
```

The two Python steps enable automatic scheduling of untimed scene projects and generated sound effects. The main renderer and recorded tracks can run without Python. Set VIDEO_MAKER_PYTHON to use a different interpreter.

With a compatible Chromium already installed you can skip the browser download and set CHROME to its executable. On macOS, for example, use `export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`. No network is needed for normal rendering.

## Production commands

The assistant normally runs these. To use the editor by hand, create a folder, author the content, then run production.

```sh
node video.mjs new projects/first --brief "Show how to fold a paper airplane"
# Write the brief, script, visuals and any audio in projects/first.
node video.mjs produce projects/first
```

`--brief -` reads plain text from stdin. The request is kept in BRIEF.md. Never interpolate untrusted text into a shell command. The new project includes a disposable test slate. Production rejects the untouched slate unless every beat provides a clip, image or scene.

`produce DIR` validates the project, previews the first and last frames, cover time, beats and transitions with guides, renders a full draft, exports the final film, verifies it and packages the delivery. For a creative review between passes use the two commands below.

```sh
node video.mjs produce projects/first --draft-only
# Inspect picture, script, captions and sound. Revise and repeat as needed.
node video.mjs produce projects/first --final-only
```

The final phase checks and renders the current source afresh. It does not check whether a person or assistant watched the draft. The editor keeps individual check, preview, draft, render and verify commands for focused work.

- **build/delivery/** contains only final.mp4, cover.jpg and any nonempty caption.txt and subtitles.srt. Creating this local folder does not publish the video.
- **build/production.json** records the latest run's stages, technical status, warnings, files or failure. A failed or draft-only run preserves any previous package. Only use the delivery when the current run is verified and the content has been reviewed.
- **REVIEW.md** is for observations about the actual picture, audio and public copy. Automated checks cannot assess factual accuracy, creative quality or intelligibility.

To enforce required outputs on a project, add `"delivery":{"voice":true,"subtitles":true,"caption":true}` to project.json with only the fields you need. A required recording uses role voice. Draft-only builds report missing deliverables so visual work can continue. Full production and final-only builds stop on missing requirements. These checks cover track configuration, overall audio presence and nonempty sidecars. They cannot recognize the speaker or judge transcript accuracy. Use `"voice":false` for intentional silent versions with unused narration notes.

Already have a project? Skip new and run the very same check, preview, draft, render and verify commands on its folder. Authored timelines and recordings stay in place. Older projects use a scene-edits.json review file. See [how existing projects load](ORIGINAL.md).

**New creates a technical test slate.** Replace it before delivery. The template has an empty style object and no logo, palette, font assets, voice, soundtrack, ending, narrative structure or editorial policy. The numbered timing slate is disposable. Each project owns every creative decision. Use any directory, including a separate repository. The command refuses to overwrite an existing project. Keep source backups as the default projects/ folder is ignored by Git.

For a working example combining the tools, run `node video.mjs render examples/handoff`. The [film](examples/handoff/scenes/film.js) combines a fixed-step physics simulation and smooth camera travel with a [scripted text effect](examples/handoff/script.json), a [3D scene](examples/handoff/scenes/turn.js) and a sound cue. Only that project defines the look.

See [Orbit](examples/orbit/scenes/film.js) for an isolated motion study. Run `npm run demo` to recreate it. It is never loaded by new projects. Run `npm test` to exercise the editor, including a short synthetic footage and sound test.

## Editing

| Project source | Purpose |
| --- | --- |
| BRIEF.md | Intent, audience, references, production constraints and shot plan |
| facts.md | Private evidence and asset rights |
| project.json | Frame size, rate, duration in seconds, media, cover time and timing options |
| script.json | Ordered beats, narration, subtitles and scene-specific data |
| style.json | Any JSON structure your own scene code needs |
| assets/ | Local video, stills, fonts, effects and recorded audio |
| scenes/film.js | Project-owned Canvas drawing and optional cover |
| caption.txt | Exact public copy, exported verbatim |

Use `preview DIR` to sample each beat or specify times in seconds. Add `--safe` for guides. Use `draft DIR 1.25 2.8` for a fast range at half size and full frame rate. A full draft or render writes **review.html** beside the MP4. Open it locally in an H.264-capable browser. Pick a beat, scrub, step by frame, adjust timing and edit copy. Download script.json, preserve your original, replace the project's source script and rebuild. The review page shows the last encode. Changing words does not re-record a voice. Full frame-accurate checks should use the exported file and ffprobe.

Generated folders are build/preview, build/draft, build/render and build/delivery. Each successful command replaces its own folder. Save versions elsewhere. Run one build per project at a time. The final package includes final.mp4, cover.jpg, subtitles.srt, caption.txt, master.wav, sheet.jpg, qc.json, review.html, timeline.json and narration.txt. Only send the selected delivery files. The timeline, script and review page can contain internal material.

## Timeline

The first beat begins at 0. Each beat ends at the next start or the project duration. Use unique IDs with letters, digits, hyphens or underscores. Display boundaries round to the nearest frame. The total rounds up. Use independent fields for speech, designed text and subtitle text. Omit unused fields. No text is automatically spoken or burned into the video.

```json
[
  {"id":"start","at":0,"text":"A","say":"First phrase","subtitle":"First phrase","subtitleEnd":1.3},
  {"id":"detail","at":1.5,"clip":"assets/select.mp4","in":2,"subtitle":"Second phrase"}
]
```

To use footage, supply a local clip and an optional source in-point. It fills the canvas with a center crop. The source must have enough material. Draw a transparent overlay in film.js. To include source sound, add the same file to the audio list, with matching in, at and duration. For a still, map a name to its path in project.images and use that name as beat.image in the slate or draw it using images[name]. Local font entries take file, family and optional weight and style. Use CSS font names in your drawing code. For right-to-left copy set ctx.direction and ctx.textAlign in the project.

### Recording and alignment

Record separately with any tool. Use one joined take where appropriate. Set project.alignment to a project-relative JSON file. The editor can work entirely with manual beat times. Alignment example with seconds relative to the beginning of each line follows.

```json
{"lines":[{"id":"detail","orig_start":1.6,"words":[{"w":"Second","s":0.04,"e":0.33},{"w":"phrase","s":0.35,"e":0.9}]}]}
```

An explicit beat.at wins over orig_start for the picture. Word cues use orig_start, falling back to beat.at. Cue names are `line:detail` and `word:detail:0` with zero-based word indices. Use them in cue(), coverAt, retime and audio. Set subtitleStart and subtitleEnd for independent SRT boundaries. Times are absolute seconds on the final playback clock. Apply any voice cuts or speed changes to the recording and its timing file together.

Add these fields to project.json for local audio. Use only material you are entitled to use. Inputs can be any audio format supported by FFmpeg.

```json
{
  "alignment":"assets/words.json",
  "audio":[
    {"file":"assets/take.wav","role":"voice","gainDb":-1},
    {"file":"assets/click.wav","at":"word:detail:0","offset":-0.02,"gainDb":-12},
    {"file":"assets/room.wav","in":1,"duration":3,"fadeIn":0.1,"fadeOut":0.4,"gainDb":-24}
  ]
}
```

Audio defaults to time zero at unity gain. A short source ends naturally. Specify duration to trim deliberately and time a fade-out relative to that trim. A voice role guards against accidentally clipping the end of a long recording with known duration. The independent 48 kHz stereo mix includes a limiter. Set levels according to the brief and read qc.json. No audio inputs produce a silent stereo track.

### Timed effects

Add an optional sfx.json in the project folder. Use a list such as `[{"type":"slide","at":"scene:detail","gain":0.35}]`. Effects share the voice and frame clock. The bundled audio tools process explicitly selected effects, voice and any configured background bed. The final mixer adds any remaining local audio tracks. New projects start silent. The optional usePhysicsSound setting includes cues that scene code registers in MOTION.cues. Registered cues also appear in physics-sfx.json.

## Motion API

Export a synchronous `draw({ctx, w, h, frame, t, lt, u, p, beat, style, images, subtitle, cue, m, art, motion, kit, FX, THREE})` from scenes/film.js. Use sibling ES modules for larger films. Export `cover` with the same arguments for custom cover artwork. Otherwise coverAt samples the film. Draw from time alone. Each frame starts with a cleared canvas. Avoid wall clocks, random state and previous-frame dependencies. Use trusted project code and project-relative assets only.

- kit supplies the full motion scene context. Its X is the active canvas context. FX and THREE are the kit.FX and kit.THREE objects. Use kit.stage3D(), kit.MK, kit.text, kit.D, kit.wordTime(), kit.beatPulse() and the rest of the upstream API alongside m.camera(). Export an async setup(args) to prepare assets and simulations once for the film.
- Use `node video.mjs moves` for all 112 entries. For simple drawing functions, include `"moves":[{"id":"blurIn","text":"Example","at":0.1,"size":72,"x":540,"y":500}]` on a beat. The renderer draws these effects after scene content. A move's at defaults to the beat start and accepts word, line, beat and bar cues. The library includes timing rules and effects requiring functions, images or preparation. Use their documented API in code. Several effects use original design coordinates, so check position on other aspect ratios.
- Set style.json palette and fonts by role to style kit.P and kit.text. Use `node video.mjs styles` to see the 19 optional presets. Set preset in style.json only when the project calls for one. The editor never selects a preset from previous work.
- A beat can specify `"scene":"scenes/detail.js"`. The file registers MOTION.scene with the beat's id. Its draw(t, lt, kit, frame) receives the same data as film.draw in the fourth argument. A film can interleave these modules with ordinary beats, footage or stills. Both use the same transitions and optional overlay.
- ctx is a standard Canvas 2D context. w and h always use the full design resolution. p is the compiled project including beats, cue times and style. t is global seconds. lt is local seconds. u runs from 0 to just below 1 within a beat.
- cue('word:detail:0') gives an exact playback time. Use t for sync-sensitive actions, subtitles and text. A single draw function runs across every boundary. Draw global continuity or make cuts as the brief requires.
- m provides clamp, mix, progress, smooth, travel, camera, through and retime. See [the math](engine/motion.js). m.travel takes normalized progress and an optional acceleration fraction. m.camera takes time, initial [x,y,zoom] and moves [start,end,x,y,zoom,optionalRamp]. Overlap the intervals for a flowing path. Use m.through(ctx, camera, w/2, h/2, paint) to draw in world coordinates.
- Optional project.retime pairs map playback seconds or cues to design seconds. For example `[[0,0],["line:detail",1.3],[3,3]]`. art uses the exact mapping. motion applies an optional smoothing radius in seconds, e.g. `"smoothing":0.2`, to soften changes in speed. Both equal t without anchors. For physics, compute related positions from the same clock.
- For project-specific preview guides set safe to [left,top,right,bottom] as fractions of the frame.

## Transitions

Test the independent [transition project](examples/transitions/script.json) with `node video.mjs render examples/transitions`. Set the incoming beat's transition in review.html or directly in script.json. Omit the field for a hard cut or continuous global animation.

```json
{"id":"next","at":2.5,"transition":{"type":"wipe","dir":"up","dur":0.5}}
```

All ten types are supported. Choose cut, crossfade, dip, flash, wipe, push, zoom, iris, blinds or glitch. A transition is centered on the beat boundary. The adjacent halves must fit and cannot overlap another transition. Duration defaults to 0.4 seconds. Both scenes draw during the overlap. lt may be negative or extend past the beat. u is clamped. A transition between recorded clips holds the first or last selected image beyond the trim. Audio keeps its own timing. Set fades explicitly. Existing scene projects automatically use their original transition definitions and compositing behavior.

- Set dir to ltr, rtl, up or down for push and wipe. Set at to [x,y] in design pixels for iris. Set n for blinds. Set color for dip or flash. Use color with bar for a visible reveal outline. Set ease to linear for a constant-speed push, wipe or zoom.
- For optional temporal sampling, add `"motionBlur":{"samples":4,"shutter":0.5,"transitions":true,"ranges":[[1,1.5]]}` to project.json. Set blur to true on a beat to sample its entire duration. This resamples drawing and transitions within the shutter interval. It does not invent intermediate footage. A film can export overlay(args) to draw sharp, fixed elements after compositing.
- The archive, inventory and MIT notice are in upstream/. See [original tools](ORIGINAL.md) for all 112 moves, the 3D engine, beat timing and additional workflows.

## Delivery quality

Defaults are 1080 × 1920 at 60 fps. Set any even width and height in project.json, including landscape or square. Set samples to 2 for 2× spatial supersampling with Lanczos downscaling of fine artwork. It costs more time and memory. Each output frame is drawn directly at its own timestamp. A 30 fps source still contains only 30 unique source frames per second.

The final uses lossless PNG frame transport, H.264 CRF 15, SDR BT.709, 4:2:0, AAC stereo at 48 kHz and fast start. Use SDR footage prepared for this color space. HDR tone mapping and color grading are outside this editor. The QC pass decodes the complete movie and checks video timestamps, stream formats, frame count and audio duration. It reports integrated loudness, true peak, repeated downscaled luma frames and times of the largest visual changes. Intentional holds and cuts can register. Use these measurements to find frames to inspect. Listen to the result and review text, attribution, transitions and crops manually.

## Design lineage

Video Maker integrates the pinned [video-ad-editor](https://github.com/majedphotos/video-ad-editor) motion library with the local footage, timing, compositing and delivery workflow. The archive is included under its original license. The normal workflow runs locally and leaves publishing to the user. Extra production tools can require additional dependencies or services. Read [the toolkit guide](ORIGINAL.md) before invoking them.
