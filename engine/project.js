import {windows} from './transitions.js'
import fs from 'node:fs'
import path from 'node:path'

export function requireThat(ok, message) {
  if (!ok) throw Error(message)
}
const str = x => typeof x === 'string'
const seconds = n => Number.isFinite(n) && n >= 0
const idPattern = /^[a-zA-Z0-9_-]+$/

export function local(root, file) {
  requireThat(str(file) && !path.isAbsolute(file), 'Expected a relative file path')
  const target = fs.realpathSync(path.resolve(root, file))
  requireThat(target.startsWith(root + path.sep) && fs.statSync(target).isFile(), 'Invalid file ' + file)
  return target
}

export function compile(project, lines, alignment = {lines: []}, voice = []) {
  const {fps, width, height, duration} = project
  for (const size of [width, height])
    requireThat(Number.isInteger(size) && size >= 16 && size % 2 === 0, 'Use even width and height')
  requireThat(Number.isInteger(fps) && fps > 0 && fps <= 240, 'Invalid fps')
  requireThat(seconds(duration) && duration > 0, 'Invalid duration')
  const frames = Math.ceil(duration * fps - 1e-8)
  const end = frames / fps
  requireThat(Array.isArray(lines) && lines.length, 'Add a beat to script.json')
  const markers = new Map(), ids = new Set()
  const aligned = alignment.lines.map(l=>l.id)
  requireThat(new Set(aligned).size === aligned.length && aligned.every(id=>lines.some(l=>l.id===id)),
    'Alignment has duplicate or unknown line IDs')
  const beats = lines.map((line, i) => {
    const {id} = line
    requireThat(str(id) && idPattern.test(id) && !ids.has(id), 'Missing or duplicate beat id ' + id)
    ids.add(id)
    for (const key of ['say', 'text', 'subtitle'])
      requireThat(line[key] === undefined || str(line[key]), 'Invalid ' + key + ' in ' + id)
    const timing = alignment.lines.find(l => l.id === id)
    const origin = timing?.orig_start ?? line.at
    const at = line.at ?? origin
    requireThat(seconds(at) && at < end && (i || at === 0), 'Check beat start (first must be 0) for ' + id)
    markers.set('line:' + id, at)
    markers.set('scene:' + id, at)
    const words = (timing?.words ?? []).map(({s, e, w}, k) => {
      requireThat(seconds(origin) && seconds(s) && e > s && seconds(e) && origin + e <= end + 1e-6,
        'Invalid word timing in ' + id)
      markers.set('word:' + id + ':' + k, origin + s)
      return {start:origin + s, end:origin + e, text:w}
    })
    return {...line, at, words, frame:Math.round(at * fps)}
  })
  for (const [i, beat] of beats.entries()) {
    beat.until = beats[i + 1]?.at ?? end
    beat.last = beats[i + 1]?.frame ?? frames
    requireThat(beat.last > beat.frame, 'Beat order or sub-frame duration at ' + beat.id)
    if (beat.clip) requireThat(seconds(beat.in ?? 0), 'Invalid clip in point')
  }
  for(const l of voice) {
    markers.set('line:'+l.id,l.start)
    l.words?.forEach((w,i)=>markers.set('word:'+l.id+':'+i,w.s))
  }
  function resolve(value) {
    if (seconds(value)) return value
    const grid=/^(beat|bar):(\d+)$/.exec(value)
    if(grid) return (project.beatOffset??0)+Number(grid[2])*60/(project.bpm??120)*(grid[1]==='bar'?(project.beatsPerBar??4):1)
    requireThat(markers.has(value), 'Unknown time or cue ' + value)
    return markers.get(value)
  }
  const sections=(project.sections??[]).map(section=>({
    ...section,start:resolve(section.start??section.at)
  })).sort((a,b)=>a.start-b.start)
  sections.forEach((s,i)=>{ s.end??=sections[i+1]?.start??end })
  const cover = resolve(project.coverAt ?? 0)
  requireThat(cover < end, 'Cover outside video')
  const audio = (project.audio ?? []).map(track => {
    const at = resolve(track.at ?? 0) + (track.offset ?? 0)
    const length = track.duration ?? end - at
    requireThat(seconds(at) && seconds(length) && length > 0 && at + length <= end + 1e-6 &&
      seconds(track.in ?? 0) && Number.isFinite(track.gainDb ?? 0) &&
      seconds(track.fadeIn ?? 0) && seconds(track.fadeOut ?? 0) &&
      (track.fadeIn ?? 0) + (track.fadeOut ?? 0) <= length, 'Invalid audio timing or gain for ' + track.file)
    return {...track, at, length}
  })
  const anchors = (project.retime ?? []).map(([time, design]) => [resolve(time), design])
  for (const [i, [t, d]] of anchors.entries())
    requireThat(seconds(d) && (!i || (t > anchors[i-1][0] && d > anchors[i-1][1])), 'Retime pairs must increase')
  requireThat(seconds(project.smoothing ?? 0), 'Invalid smoothing radius')
  requireThat([1, 2].includes(project.samples ?? 1), 'Use samples 1 or 2')
  requireThat(/^[a-z]{3}$/.test(project.language ?? 'und'), 'Use a three-letter language code')
  const captions = beats.filter(b => b.subtitle?.trim()).map(b => {
    const start = b.subtitleStart ?? b.at, stop = b.subtitleEnd ?? b.until
    requireThat(seconds(start) && seconds(stop) && stop > start && stop <= end + 1e-6, 'Bad subtitle ' + b.id)
    return {start, stop, text:b.subtitle.trim()}
  })
  captions.forEach((c, i) => requireThat(!i || c.start >= captions[i-1].stop, 'Subtitles overlap'))
  if(project.motionBlur) {
    const {samples=4,shutter=.5,ranges=[]}=project.motionBlur
    requireThat(Number.isInteger(samples) && samples>=2 && samples<=16 && shutter>0 && shutter<=1 &&
      Array.isArray(ranges) && ranges.every(([a,b])=>seconds(a)&&seconds(b)&&b>a),'Invalid motion blur')
  }
  return {...project, sections, transitions:windows(beats,fps), frames, duration:end, beats, audio, anchors, captions, cover, cues:Object.fromEntries(markers)}
}

export function load(dir) {
  const root = fs.realpathSync(dir)
  const read = name => fs.readFileSync(local(root, name), 'utf8')
  const json = name => JSON.parse(read(name))
  const p = json('project.json')
  const lines = json('script.json')
  const data = compile(p, lines, p.alignment ? json(p.alignment) : undefined)
  data.style = json('style.json')
  const files = ['scenes/film.js', ...Object.values(p.images ?? {}), ...(p.fonts ?? []).map(f => f.file),
    ...data.audio.map(a => a.file), ...data.beats.filter(b => b.clip).map(b => b.clip)]
  for (const file of files) local(root, file)
  for (const b of data.beats) if (b.scene) local(root,b.scene)
  for (const b of data.beats) if (b.image)
    requireThat(Object.hasOwn(data.images ?? {}, b.image), 'Unknown image ' + b.image)
  return {root, data, lines, caption:read('caption.txt')}
}

export function srt(captions) {
  function stamp(t) {
    let n = Math.round(t * 1000)
    const pad = (v, size=2) => String(Math.floor(v)).padStart(size, '0')
    return pad(n/3600000)+':'+pad(n/60000%60)+':'+pad(n/1000%60)+','+pad(n%1000,3)
  }
  return captions.map(({start,stop,text}, i) =>
    [String(i+1), stamp(start)+' --> '+stamp(stop), text, ''].join('\n')).join('\n')
}
