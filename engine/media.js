import {spawn, spawnSync} from 'node:child_process'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {once} from 'node:events'
import {local, requireThat} from './project.js'

export function run(bin, args) {
  const result = spawnSync(bin, args, {encoding:'utf8', maxBuffer:64*1024*1024})
  if (result.error) throw result.error
  if (result.status !== 0) throw Error(bin + ' failed ' + result.stderr.slice(-1800))
  return result
}
const base = ['-hide_banner','-loglevel','error','-y']
export const ff = (...args) => run('ffmpeg', [...base, ...args])
export const probe = file => JSON.parse(run('ffprobe', ['-v','error','-show_streams','-of','json',file]).stdout).streams

export function checkMedia(root, p) {
  function check(file, type, start, duration) {
    const stream = probe(local(root,file)).find(s => s.codec_type === type)
    requireThat(stream, 'Missing ' + type + ' stream in ' + file)
    if (stream.duration)
      requireThat(Number(stream.duration) + .001 >= start + duration, 'Insufficient ' + type + ' in ' + file)
  }
  for (const b of p.beats) if (b.clip)
    check(b.clip,'video',b.in ?? 0,(b.last-b.frame)/p.fps)
  for (const a of p.audio) {
    check(a.file,'audio',a.in ?? 0,a.duration ?? 0)
    if (a.role==='voice' && a.duration===undefined) {
      const voice=probe(local(root,a.file)).find(s=>s.codec_type==='audio')
      requireThat(!voice.duration || Number(voice.duration)-(a.in ?? 0)<=a.length+1/p.fps,
        'Voice exceeds timeline. Extend duration or set the intentional trim in audio[].duration')
    }
  }
}

// Prepare an independent 48 kHz sample clock before video encoding.
// Short cues end naturally. Silence is padded only at the end of the master.
export function mix(root, p, output) {
  const inputs = [], filters = []
  const samples = t => Math.round(t * 48000)
  for (const [i, a] of p.audio.entries()) {
    inputs.push('-i',local(root,a.file))
    const chain = ['aresample=48000', 'aformat=sample_fmts=fltp:channel_layouts=stereo',
      'atrim=start_sample=' + samples(a.in ?? 0) + ':end_sample=' + samples((a.in ?? 0)+a.length),
      'asetpts=N/SR/TB', 'volume=' + (a.gainDb ?? 0) + 'dB']
    if (a.fadeIn) chain.push('afade=t=in:d=' + a.fadeIn)
    if (a.fadeOut) chain.push('afade=t=out:st=' + (a.length - a.fadeOut) + ':d=' + a.fadeOut)
    chain.push('adelay=' + samples(a.at) + 'S:all=1')
    filters.push('['+i+':a:0]' + chain.join(',') + '[a'+i+']')
  }
  if (!p.audio.length) inputs.push('-f','lavfi','-i','anullsrc=r=48000:cl=stereo')
  const labels = p.audio.map((_,i) => '[a'+i+']').join('')
  const source = labels ? labels+'amix=inputs='+p.audio.length+':normalize=0,alimiter=limit=0.82:level=false:latency=true,' : '[0:a]'
  filters.push(source+'apad,atrim=end_sample='+samples(p.duration)+'[master]')
  ff(...inputs,'-filter_complex',filters.join(';'),'-map','[master]','-c:a','pcm_s24le',output)
}

// Composite the same transparent canvas over silent footage for stills and movies.
function picture(root,p,start,count,width,height) {
  const inputs = [], graph = [], layers = []
  const scale = width+':'+height
  const clips = p.beats.filter(b => b.frame < start+count && b.last > start)
  graph.push('[0:v]scale='+scale+':flags=lanczos,format=rgba[art]')
  if (clips.some(b => b.clip)) {
    for (const b of clips) {
      const first = Math.max(start,b.frame)
      const n = Math.min(start+count,b.last) - first
      const i = layers.length + 1
      if (b.clip) inputs.push('-ss',String((b.in ?? 0)+(first-b.frame)/p.fps),'-t',String(n/p.fps),
        '-i',local(root,b.clip))
      else inputs.push('-f','lavfi','-i','color=black:s='+width+'x'+height+':r='+p.fps)
      const label = '[bg'+i+']'
      graph.push('['+i+':v:0]fps='+p.fps+',scale='+scale+':force_original_aspect_ratio=increase:flags=lanczos,'+
        'crop='+scale+',setsar=1,format=rgb24,tpad=stop_mode=clone:stop=1,trim=end_frame='+n+',setpts=PTS-STARTPTS'+label)
      layers.push(label)
    }
    graph.push(layers.join('')+'concat=n='+layers.length+':v=1:a=0[base]')
    graph.push('[base][art]overlay=format=rgb:shortest=1[rgb]')
  } else graph.push('[art]format=rgb24[rgb]')
  return {inputs,graph}
}

export async function encode(root,p,frame,output,{start,count,width,height,still=false,cover=false,draft=false}) {
  const {inputs,graph} = picture(root,p,start,count,width,height)
  const codec = still ? ['-q:v','1','-pix_fmt','yuvj444p'] : [
    '-c:v','libx264','-preset',draft?'veryfast':'medium','-crf',draft?'21':'15',
    '-g',String(2*p.fps),'-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709']
  graph.push(still ? '[rgb]null[out]' : '[rgb]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[out]')
  const proc = spawn('ffmpeg',[...base,'-f','image2pipe','-framerate',String(p.fps),'-c:v','png','-i','pipe:0',
    ...inputs,'-filter_complex',graph.join(';'),'-map','[out]','-frames:v',String(count), ...codec,output],
    {stdio:['pipe','ignore','inherit']})
  async function* frames() {
    for (let i=0; i<count; i++) {
      if (i && i%(5*p.fps)===0) console.log('Frame',i,'of',count)
      yield await frame(start+i,cover)
    }
  }
  try {
    const [[code]] = await Promise.all([once(proc,'close'), pipeline(Readable.from(frames()),proc.stdin)])
    requireThat(code === 0,'FFmpeg encoding failed')
  } finally { if (proc.exitCode === null) proc.kill() }
}

export function mux(pic, master, dest, p, start, count) {
  const lang = 'language='+(p.language ?? 'und')
  ff('-i',pic,'-ss',String(start/p.fps),'-t',String(count/p.fps),'-i',master,
    '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','256k',
    '-metadata:s:v:0',lang,'-metadata:s:a:0',lang,'-movflags','+faststart',dest)
}

export function sheet(file, output, duration, width, height) {
  const n = Math.min(60, Math.ceil(duration * 2))
  const cols = Math.min(n, Math.ceil(Math.sqrt(n * (width > height ? 1 : 2))))
  const size = width > height ? '320:-2' : '160:-2'
  ff('-i',file,'-vf','fps='+n/duration+':round=up,scale='+size+',tile='+cols+'x'+Math.ceil(n/cols),
    '-frames:v','1','-q:v','2',output)
}
