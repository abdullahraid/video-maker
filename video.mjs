#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {openProject,assemble} from './engine/workflow.js'
import {original,toolkit,python} from './engine/original.js'
import {requireThat,srt} from './engine/project.js'
import {createProject,produce,replaceOutput} from './engine/production.js'
import {checkMedia,run,encode,mux,sheet} from './engine/media.js'
import {inspect} from './engine/verify.js'

const help = `video-maker • node video.mjs <command> [project directory]
  workflow                   Print the production guide for any assistant
  new DIR [--brief TEXT]     Start a fresh project (use --brief - for stdin)
  produce DIR                Check, preview, draft, render, verify and package
                             --draft-only stops for review, --final-only resumes
  doctor                     Check dependencies and launch the renderer
  moves [list|plan ...]      Explore the motion library or plan a sequence
  styles                     List optional style presets
  library                    Locate motion modules, examples and reference docs
  tools                      List production tools
  tool PATH [args...]        Run a production tool
  audit                      Verify all pinned upstream files
  check DIR                  Validate timing, assets and source lengths
  preview DIR [seconds...]   Render stills, optionally --safe
  draft DIR [start end]      Half-size review movie, in seconds
  render DIR                 Full-quality delivery and QC
  verify DIR                 Recheck the latest final movie`

const save = (file,data) => fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n')

async function main() {
  const [action,...args]=process.argv.slice(2)
  if(action==='workflow') return process.stdout.write(fs.readFileSync(new URL('./SKILL.md',import.meta.url)))
  if(action==='original') return original(args) // older automation
  if(action==='library') return console.log(toolkit())
  if(action==='tools') return original(['list'])
  if(action==='tool') return original(['run',...args])
  if(action==='audit') return original(['verify'])
  if(action==='styles') {
    const file=path.join(toolkit(),'motion/styles/catalog.json')
    for(const style of JSON.parse(fs.readFileSync(file)).styles) console.log(style.id,style.name)
    return
  }
  if(action==='moves') {
    if(!args.length||args[0]==='list') {
      const file=path.join(toolkit(),'motion/moves/catalog.json')
      for(const item of JSON.parse(fs.readFileSync(file)).moves)
        console.log(item.n,item.id,item.role,item.name)
      return
    }
    return original(['moves',...args])
  }
  const {positionals:[cmd,dir,...rest],values} = parseArgs({allowPositionals:true,options:{
    brief:{type:'string'}, 'draft-only':{type:'boolean'}, 'final-only':{type:'boolean'},
    safe:{type:'boolean'}, help:{type:'boolean',short:'h'}
  }})
  if (!cmd || values.help) return console.log(help)
  requireThat(values.brief===undefined||cmd==='new','Use --brief with new')
  const draftOnly=values['draft-only'],finalOnly=values['final-only']
  requireThat(!(draftOnly||finalOnly)||cmd==='produce','Use production flags with produce')
  requireThat(!(draftOnly&&finalOnly),'Choose only one production phase')
  if (cmd==='doctor') {
    const {launch}=await import('./engine/browser.js')
    for (const tool of ['ffmpeg','ffprobe']) console.log(run(tool,['-version']).stdout.split('\n')[0])
    requireThat(run('ffmpeg',['-hide_banner','-encoders']).stdout.includes('libx264'),'FFmpeg needs libx264')
    console.log('Motion library',toolkit())
    for(const dep of ['numpy','scipy']) {
      try {run(python(),['-c','import '+dep]); console.log(dep,'available')}
      catch {console.log(dep,'missing (optional scheduling or synthesized sound)')}
    }
    const browser=await launch()
    console.log('Chromium',browser.version(),'• Node',process.version)
    return browser.close()
  }
  requireThat(dir && ['new','produce','check','preview','render','draft','verify'].includes(cmd),help)
  requireThat(!values.safe || cmd==='preview','Safety guides apply only to previews')
  requireThat(cmd==='preview' || (cmd==='draft' && rest.length===2) || !rest.length,help)
  if (cmd==='new') {
    const brief=values.brief==='-' ? fs.readFileSync(0,'utf8') : values.brief
    console.log('Created',createProject(dir,brief))
    console.log('Follow SKILL.md to author the video before production.')
    return
  }
  if(cmd==='produce') return produce(dir,values,execute)
  return execute(cmd,openProject(dir),rest,values.safe)
}

async function execute(cmd,{root,data:p,lines,caption},rest=[],safe=false) {
  const build=path.join(root,'build')
  const target=path.join(build,cmd==='verify'?'render':cmd)
  if (cmd==='verify') {
    const qc=await inspect(path.join(target,'final.mp4'),p)
    requireThat(fs.readFileSync(path.join(target,'caption.txt'),'utf8')===caption,'Caption changed since export')
    requireThat(fs.readFileSync(path.join(target,'subtitles.srt'),'utf8')===srt(p.captions),'Subtitles changed since export')
    console.log(qc)
    return qc
  }
  checkMedia(root,p)
  console.log(p.width+'×'+p.height, p.fps+' fps',p.frames+' frames',p.duration+' s')
  if (cmd==='check') {
    console.log('Joined take\n'+p.beats.map(b=>b.say).filter(Boolean).join(' '))
    return
  }

  const {launch,canvas}=await import('./engine/browser.js')
  const draft=cmd==='draft', preview=cmd==='preview'
  const scale=n=> draft ? 2*Math.round(n/4) : n
  const width=scale(p.width), height=scale(p.height)
  const start=rest.length && draft ? Math.round(Number(rest[0])*p.fps) : 0
  const stop=rest.length && draft ? Math.round(Number(rest[1])*p.fps) : p.frames
  requireThat(start>=0 && stop<=p.frames && stop>start,'Bad range')
  const count=stop-start
  fs.mkdirSync(build,{recursive:true})
  const work=fs.mkdtempSync(path.join(build,'.tmp-'))
  const out=name=>path.join(work,name)
  try {
    const browser=await launch()
    try {
      const frame=await canvas(browser,root,p,width,height,draft?1:(p.samples??1),safe)
      const still=(i,name,cover=false)=>encode(root,p,frame,out(name),{start:i,count:1,width,height,still:true,cover})
      if(p.physicsCues) save(out('physics-sfx.json'),p.physicsCues)
      if (preview) {
        const times=rest.length ? rest.map(Number) : p.beats.map(b=>(b.frame+b.last-1)/(2*p.fps))
        for (const t of times) {
          requireThat(t>=0 && t<p.duration,'Preview time outside timeline')
          const i=Math.min(p.frames-1,Math.round(t*p.fps))
          await still(i,'frame-'+String(i).padStart(6,'0')+'.jpg')
        }
      } else {
        if (!draft) await still(Math.min(p.frames-1,Math.round(p.cover*p.fps)),'cover.jpg',true)
        await encode(root,p,frame,out('picture.mp4'),{start,count,width,height,draft})
      }
    } finally { await browser.close() }
    if (!preview) {
      const movie=out(draft?'draft.mp4':'final.mp4')
      assemble(root,p,work)
      mux(out('picture.mp4'),out('master.wav'),movie,p,start,count)
      fs.unlinkSync(out('picture.mp4'))
      if (draft) fs.unlinkSync(out('master.wav'))
      const report=await inspect(movie,{...p,width,height,frames:count})
      console.log(report)
      save(out('qc.json'),report)
      if (start===0 && count===p.frames) {
        const html=fs.readFileSync(new URL('./engine/review.html', import.meta.url),'utf8')
        const payload=JSON.stringify({sceneSource:!!p.sceneProject,lines,starts:p.beats.map(b=>b.at),width,height,
          frames:p.frames,fps:p.fps,movie:path.basename(movie)}).replaceAll('<','\\u003c')
        fs.writeFileSync(out('review.html'),html.replace('__PAYLOAD__',()=>payload))
      }
      sheet(movie,out('sheet.jpg'),count/p.fps,width,height)
      save(out('timeline.json'),{...p,renderStart:start/p.fps,renderEnd:stop/p.fps})
      fs.writeFileSync(out('caption.txt'),caption)
      const subs=p.captions.map(c=>({...c,start:Math.max(0,c.start-start/p.fps),
        stop:Math.min(count/p.fps,c.stop-start/p.fps)})).filter(c=>c.stop>c.start)
      fs.writeFileSync(out('subtitles.srt'),srt(subs))
      fs.writeFileSync(out('narration.txt'),p.beats.map(b=>b.say).filter(Boolean).join(' ')+'\n')
    }
    replaceOutput(work,target)
    console.log(target)
  } finally { fs.rmSync(work,{recursive:true,force:true}) }
}
main().catch(e=>{ console.error(e.message); process.exitCode=1 })
