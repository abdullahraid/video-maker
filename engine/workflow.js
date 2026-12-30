import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {compile,load,local,requireThat} from './project.js'
import {toolkit,python} from './original.js'
import {run,ff,mix} from './media.js'

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'))
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value))
const exists=(root,name)=>fs.existsSync(path.join(root,name))

// Preserve authored timelines. When no timeline exists, let the original
// scheduler place lines and align scenes in scratch space, never over the take.
function schedule(root,project) {
  if(exists(root,'timeline.json')) return read(local(root,'timeline.json'))
  if(project.scenes.every(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)))
    return {scenes:project.scenes,duration:project.duration??project.scenes.at(-1).end}
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'schedule-'))
  try {
    write(path.join(tmp,'project.json'),project)
    if(exists(root,'vo/words.json')) {
      const words=read(local(root,'vo/words.json'))
      fs.mkdirSync(path.join(tmp,'vo'))
      for(const line of words.lines) {
        const src=local(root,line.file)
        const dst=path.resolve(tmp,line.file)
        requireThat(dst.startsWith(tmp+path.sep),'Recording must be inside the project')
        fs.mkdirSync(path.dirname(dst),{recursive:true})
        fs.copyFileSync(src,dst,fs.constants.COPYFILE_EXCL)
      }
      write(path.join(tmp,'vo','words.json'),words)
    }
    run(python(),[path.join(toolkit(),'motion/timeline.py'),tmp])
    return read(path.join(tmp,'timeline.json'))
  } finally {fs.rmSync(tmp,{recursive:true,force:true})}
}

function loadScenes(root,project) {
  const timeline=schedule(root,project)
  const {scenes,vo=[]}=timeline
  requireThat(scenes?.length,'Missing scenes in timeline')
  if(exists(root,'scene-edits.json')) {
    const edits=read(local(root,'scene-edits.json'))
    requireThat(edits.length===scenes.length && edits.every((e,i)=>e.id===scenes[i].id),
      'scene-edits.json does not match the current scene list')
    for(const [i,edit] of edits.entries()) {
      const scene=scenes[i]
      scene.start=edit.at
      scene.end=edits[i+1]?.at??timeline.duration
      scene.transition=edit.transition??null
      scene.subtitle=edit.subtitle
    }
  }
  const audio=[...(project.audio??[])]
  if(!audio.some(a=>a.role==='voice')) {
    if(exists(root,'vo/vo_full.wav')) audio.push({file:'vo/vo_full.wav',role:'voice'})
    else for(const l of vo) if(l.file) audio.push({file:l.file,at:l.start,role:'voice'})
  }
  const lines=scenes.map((sc,i)=>{
    const source=project.scenes.find(s=>s.id===sc.id)??{}
    const file=sc.file??source.file??'scenes/'+sc.id+'.js'
    local(root,file)
    sc.file=file
    const words=vo.filter(l=>sc.lines?.includes(l.id))
    const say=words.map(l=>l.text).join(' ')
    return {id:sc.id,at:i?sc.start:0,scene:file,say,subtitle:sc.subtitle??source.subtitle??'',transition:sc.transition}
  })
  // Keep the upstream compositor responsible for its own overlapping windows,
  // stage, custom transitions, post-processing and temporal samples.
  const data=compile({width:project.width??1080,height:project.height??1920,fps:project.fps??60,
    bpm:project.bpm,beatsPerBar:project.beatsPerBar,beatOffset:project.beatOffset,
    duration:timeline.duration??project.duration,audio,language:project.language,coverAt:project.coverAt,
    samples:project.samples,safe:project.safe},lines.map(({transition,...rest})=>rest),undefined,vo)
  data.usePhysicsSound=project.usePhysicsSound
  data.sceneProject=project
  data.sceneTimeline=timeline
  data.style={}
  return {root,data,lines,caption:exists(root,'caption.txt')?fs.readFileSync(local(root,'caption.txt'),'utf8'):''}
}

export function openProject(dir) {
  const root=fs.realpathSync(dir)
  const project=read(local(root,'project.json'))
  if(!project.scenes?.length && !exists(root,'script.json') && exists(root,'timeline.json'))
    project.scenes=read(local(root,'timeline.json')).scenes
  const result=project.scenes?.length?loadScenes(root,project):load(root)
  const p=result.data
  if(p.sceneTimeline) {
    p.sceneTimeline.bpm??=project.bpm??120
    p.sceneTimeline.beatsPerBar??=project.beatsPerBar??4
    p.sceneTimeline.beatOffset??=project.beatOffset??0
  }
  requireThat(!p.sceneTimeline?.bpm || p.sceneTimeline.bpm>0,'Invalid timeline bpm')
  if(exists(root,'sfx.json')) p.sfx=read(local(root,'sfx.json'))
  if(project.music) p.music=project.music
  requireThat(!p.sfx || Array.isArray(p.sfx),'Expected a list in sfx.json')
  requireThat((project.bpm??120)>0 && Number.isFinite(project.bpm??120),'Invalid bpm')
  return result
}

// Give the original FX API the same word clock and scene boundaries as film.js.
export function motionInput(p) {
  if(p.sceneProject) return {project:p.sceneProject,timeline:p.sceneTimeline}
  const {width,height,fps,duration,bpm=120,beatsPerBar=4,beatOffset=0}=p
  const scenes=p.beats.map(b=>({id:b.id,start:b.at,end:b.until,lines:[b.id],
    file:b.scene??'__canvas__.js',transition:b.transition}))
  const vo=p.beats.map(b=>({id:b.id,start:b.at,end:b.until,text:b.say||b.text||'',
    words:b.words.map(w=>({w:w.text,s:w.start,e:w.end}))}))
  const timeline={width,height,fps,duration,bpm,beatsPerBar,beatOffset,scenes,vo,sections:p.sections??[]}
  const palette={bg:p.style.background??'#000000',ink:p.style.foreground??'#ffffff',
    acc:'#ffffff',hi:'#ffffff',mut:'#888888',clay:'#888888',...p.palette,...p.style.palette}
  const fonts={display:'sans-serif',body:'sans-serif',num:'sans-serif',...p.style.fonts}
  const project={...p,width,height,fps,duration,bpm,beatsPerBar,beatOffset,scenes,palette,fonts,
    extraFonts:p.fonts,
    images:p.images,style:p.style.preset,styleOverride:p.style.override,keepBrand:p.style.keepBrand}
  return {project,timeline}
}

// Optional authored sound design is rendered to a temporary stem. Combine it
// with project files on the normal sample clock. Never synthesize a default bed.
export function assemble(root,p,work) {
  const output=path.join(work,'master.wav')
  if(!p.sfx?.length&&!p.music) return mix(root,p,output)
  const tmp=fs.mkdtempSync(path.join(work,'audio-'))
  try {
    const {project,timeline}=motionInput(p)
    write(path.join(tmp,'project.json'),{...project,music:p.music})
    write(path.join(tmp,'timeline.json'),{bpm:project.bpm??120,...timeline,duration:p.duration})
    const cues=(p.sfx??[]).map(c=>({...c,at:p.cues[c.at]??c.at}))
    write(path.join(tmp,'sfx.json'),cues)
    const voices=p.audio.filter(t=>t.role==='voice')
    if(voices.length) {
      fs.mkdirSync(path.join(tmp,'vo'))
      const premix=path.join(tmp,'voice.wav')
      mix(root,{...p,audio:voices},premix)
      ff('-i',premix,'-ac','1','-c:a','pcm_s16le',path.join(tmp,'vo/vo_full.wav'))
    }
    run(python(),[path.join(toolkit(),'motion/audio.py'),tmp,...(p.music?[]:['--no-bed'])])
    const stem=path.join(tmp,'renders/audio',p.music?'master.wav':'master-nobed.wav')
    const audio=p.audio.filter(t=>t.role!=='voice')
    audio.push({file:path.relative(root,stem),at:0,length:p.duration})
    mix(root,{...p,audio},output)
  } finally {fs.rmSync(tmp,{recursive:true,force:true})}
}
