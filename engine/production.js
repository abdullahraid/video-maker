import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {requireThat} from './project.js'
import {openProject} from './workflow.js'
import {probe} from './media.js'

const template=fileURLToPath(new URL('../template/',import.meta.url))

export function createProject(dir,brief) {
  const root=path.resolve(dir)
  fs.mkdirSync(path.dirname(root),{recursive:true})
  fs.mkdirSync(root)
  fs.cpSync(template,root,{recursive:true,errorOnExist:true,force:false})
  if(brief?.trim()) fs.appendFileSync(path.join(root,'BRIEF.md'),'\n## Request\n\n'+brief.trim()+'\n')
  return root
}

// Keep the last successful output intact until its replacement is complete.
export function replaceOutput(work,target) {
  const old=work+'-old'
  if(fs.existsSync(target)) fs.renameSync(target,old)
  try { fs.renameSync(work,target) }
  catch(e) { if(fs.existsSync(old)) fs.renameSync(old,target); throw e }
  fs.rmSync(old,{recursive:true,force:true})
}

export function previewTimes(p) {
  const frames=new Set([0,p.frames-1,Math.min(p.frames-1,Math.round(p.cover*p.fps))])
  p.beats.forEach((b,i)=>{
    frames.add(Math.floor((b.frame+b.last-1)/2))
    if(!i) return
    const transition=p.sceneTimeline?.scenes[i].transition??b.transition
    const radius=transition && transition.type!=='cut' && transition!=='cut'
      ? Math.max(1,Math.round((transition.dur??.4)*p.fps/2)) : 1
    frames.add(Math.max(0,b.frame-radius))
    frames.add(b.frame)
    frames.add(Math.min(p.frames-1,b.frame+radius))
  })
  return [...frames].sort((a,b)=>a-b).map(i=>i/p.fps)
}

export function preflight({root,data:p,caption},draftOnly=false) {
  const required=p.sceneProject?.delivery??p.delivery??{}
  if(!p.sceneProject) {
    const slate=fs.readFileSync(path.join(root,'scenes/film.js'),'utf8')
    const starter=fs.readFileSync(path.join(template,'scenes/film.js'),'utf8')
    if(slate.trim()===starter.trim()) {
      requireThat(p.beats.every(b=>b.clip||b.scene||b.image),
        'Replace the timing slate in scenes/film.js or supply visuals for every beat.')
    }
  }
  const missing=[]
  if(required.voice && !p.audio.some(a=>a.role==='voice'))
    missing.push('Missing narration. Add the recording as an audio track with role voice.')
  else if(required.voice!==false && !p.audio.length && p.beats.some(b=>b.say?.trim()))
    missing.push('Spoken lines have no audio. Add a recording or set delivery.voice to false for an intentionally silent version.')
  if(required.subtitles && !p.captions.length) missing.push('Requested subtitles are missing.')
  if(required.caption && !caption.trim()) missing.push('Requested caption.txt is empty.')
  if(!draftOnly) requireThat(!missing.length,missing.join(' '))
  return missing
}

function packageDelivery(build,p,qc) {
  const render=path.join(build,'render')
  const cover=probe(path.join(render,'cover.jpg')).find(s=>s.codec_type==='video')
  requireThat(cover?.width===p.width && cover.height===p.height,'Cover dimensions do not match the project.')
  const required=p.sceneProject?.delivery??p.delivery??{}
  if(required.voice) requireThat(Number.isFinite(Number(qc.truePeakDb)),'Required audio is silent.')
  const names=['final.mp4','cover.jpg']
  for(const name of ['caption.txt','subtitles.srt'])
    if(fs.readFileSync(path.join(render,name),'utf8').trim()) names.push(name)
  const tmp=fs.mkdtempSync(path.join(build,'.delivery-'))
  try {
    for(const name of names) fs.copyFileSync(path.join(render,name),path.join(tmp,name),fs.constants.COPYFILE_FICLONE)
    replaceOutput(tmp,path.join(build,'delivery'))
  } finally { fs.rmSync(tmp,{recursive:true,force:true}) }
  return names
}

// The host creates the project and reviews its content. This runner only
// reports machine checks. Neither command execution nor QC implies approval.
export async function produce(dir,options,execute) {
  const root=fs.realpathSync(dir)
  const build=path.join(root,'build')
  fs.mkdirSync(build,{recursive:true})
  const report={status:'running',completed:[],started:new Date().toISOString()}
  const save=()=>fs.writeFileSync(path.join(build,'production.json'),JSON.stringify(report,null,2)+'\n')
  const step=async(name,task)=>{
    report.stage=name
    save()
    console.log('Production / '+name)
    const result=await task()
    report.completed.push(name)
    return result
  }
  try {
    const project=await step('check',async()=>{
      const project=openProject(root)
      report.missing=preflight(project,options['draft-only'])
      for(const issue of report.missing) console.warn(issue)
      await execute('check',project)
      return project
    })
    const p=project.data
    if(!options['final-only']) {
      const times=previewTimes(p)
      await step('preview',()=>execute('preview',structuredClone(project),times,true))
      await step('draft',()=>execute('draft',structuredClone(project)))
      report.draftWarnings=JSON.parse(fs.readFileSync(path.join(build,'draft','qc.json'))).warnings
    }
    if(options['draft-only']) {
      report.status='draft'
      console.log('Inspect the previews and draft, then continue with produce DIR --final-only.')
    } else {
      await step('render',()=>execute('render',project))
      const qc=await step('verify',()=>execute('verify',openProject(root)))
      report.warnings=qc.warnings
      report.files=await step('package',()=>packageDelivery(build,p,qc))
      report.status='verified'
      console.log('Machine checks passed. Review picture, audio and public copy before handoff.')
      console.log(path.join(build,'delivery'))
    }
  } catch(e) {
    report.status='failed'
    report.error=e.message
    throw e
  } finally {
    report.ended=new Date().toISOString()
    save()
  }
}
