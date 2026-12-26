---
name: video-maker
description: Plan, edit, render and verify local motion graphics and footage projects using a project-owned brief, script, artwork and audio.
---

# Video production workflow

Use this as a runbook with any editor, person or assistant. Read README.md for the project schema and commands. Resolve video.mjs from this package and use the intended project path as DIR.

1. Inspect the current project and its brief. For a new one run `node video.mjs new DIR`. Keep distinct clients, series, revisions and languages isolated. Preserve original media.
2. Establish the purpose, audience, format, visual references, rights and delivery criteria in BRIEF.md. Start with the project's own choices. Never infer identity, tone, style, language, sound or editorial constraints from a different video or the demo. Replace the disposable slate.
3. Check claims and source permissions where relevant. Keep evidence in facts.md. Determine public attribution from the project brief and applicable licenses.
4. Write timed beats in script.json. Keep narration, visible copy and subtitles independent. For spoken work read the joined narration by itself. Listen to the actual take across transitions at normal speed before animating. Repair interrupted thoughts in context. Update timings after any recording edits. For silent work use visual cues.
5. Plan action, focus, camera, transitions and sound against the timeline. Put design tokens in style.json, project files in assets/ and scene code in scenes/. Use elapsed seconds, deliberate holds and continuous velocity where motion carries across a boundary. Choose any effective editing style for the brief.
6. Run check, preview and draft using video.mjs. Inspect the start, middle and end of transitions. Watch at normal speed, then step through suspect frames in review.html. Recheck audio joins. Revise the source and rerender.
7. Run render and verify. Review the decoded movie, motion and audio report, opening, closing, cover, subtitles and full caption. Inspect safe areas at intended viewing size. Distinguish machine checks from listening and visual review. Record unresolved issues.
8. Hand off the requested exports and editable sources as appropriate. Keep internal notes separate. Publishing is a separate task.

## Optional original engine

See ORIGINAL.md for project formats, commands and scope. Use the original engine for existing scene modules, its full move bank, 3D scenes or a specialized upstream workflow. Use original new for a blank project in that format. Choose movement and transitions from the brief. The demo, example styles and personal preferences are never defaults for other projects. Always run timeline before original render. Keep archive integrity checks separate from checking the finished video.
