import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {probe,run} from './media.js'
import {requireThat} from './project.js'

// Stream the whole decode to avoid keeping long films in memory.
async function decode(file, options, consume) {
  const proc = spawn('ffmpeg',['-v','error','-xerror','-i',file,...options,'pipe:1'],{stdio:['ignore','pipe','inherit']})
  const done = once(proc,'close')
  for await (const chunk of proc.stdout) consume(chunk)
  requireThat((await done)[0]===0, 'Could not decode export')
}

export async function inspect(file, {fps, width, height, frames, audio, sfx, music}) {
  const streams = probe(file)
  const v = streams.find(s=>s.codec_type==='video')
  const a = streams.find(s=>s.codec_type==='audio')
  requireThat(v?.width===width && v.height===height && v.codec_name==='h264' && v.pix_fmt==='yuv420p' &&
    v.color_space==='bt709' && v.avg_frame_rate===fps+'/1', 'Video format mismatch')
  requireThat(a?.codec_name==='aac' && a.channels===2 && Number(a.sample_rate)===48000, 'Audio format mismatch')
  const duration = frames/fps
  requireThat(Math.abs(Number(a.duration)-duration)<=1/fps+.001, 'Audio duration mismatch')
  const times = run('ffprobe',['-v','error','-select_streams','v','-show_entries','packet=pts_time',
    '-of','csv=p=0',file]).stdout.trim().split('\n').map(Number).sort((a,b)=>a-b)
  requireThat(times.length === frames && times.every((t,i)=>Math.abs(t-i/fps)<.00001),'Frame timestamp mismatch')
  const size=144*96
  let prev, pending=Buffer.alloc(0), count=0, repeated=0, longest=0, streak=0, lastChange=0
  let peak={mean:0,at:0}, jump={delta:0,at:0}
  await decode(file,['-an','-vf','scale=144:96:flags=area','-fps_mode','passthrough',
    '-pix_fmt','gray','-f','rawvideo'],chunk=>{
    pending=Buffer.concat([pending,chunk])
    while (pending.length>=size) {
      const current=pending.subarray(0,size)
      pending=pending.subarray(size)
      if (prev) {
        let diff=0
        for(let i=0;i<size;i++) diff+=Math.abs(current[i]-prev[i])
        const mean=diff/size, delta=Math.abs(mean-lastChange)
        if (!diff) { repeated++; longest=Math.max(longest,++streak) } else streak=0
        if (mean>peak.mean) peak={mean,at:count/fps}
        if (count>1 && delta>jump.delta) jump={delta,at:count/fps}
        lastChange=mean
      }
      prev=current
      count++
    }
  })
  requireThat(count===frames && !pending.length,'Decoded frame count mismatch')
  let bytes=0
  await decode(file,['-vn','-f','s16le'],chunk=>{bytes+=chunk.length})
  requireThat(Math.abs(bytes/4-duration*48000)<=1024, 'Decoded audio length mismatch')
  const log = run('ffmpeg',['-hide_banner','-nostats','-i',file,'-vn','-af',
    'loudnorm=print_format=json','-f','null','-']).stderr
  const loud = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1))
  const warnings=[]
  if ((audio.length||sfx?.length||music) && !Number.isFinite(Number(loud.input_tp))) warnings.push('Configured audio is silent')
  if (Number(loud.input_tp)>-1) warnings.push('True peak exceeds −1 dBTP')
  if (longest>=fps/2) warnings.push('Check holds of half a second or longer')
  return {frames:count, fps, width, height, duration, decodedAudioSamples:bytes/4,
    lufs:loud.input_i, truePeakDb:loud.input_tp,
    motion:{repeatedLumaFrames:repeated,longestRepeatSeconds:longest/fps,largestChange:peak,largestChangeInStep:jump},
    warnings}
}
