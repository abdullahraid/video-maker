import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {run,ff} from '../engine/media.js'
import {openProject,motionInput} from '../engine/workflow.js'
import {spawnSync} from 'node:child_process'

const cli=fileURLToPath(new URL('../video.mjs',import.meta.url))
const invoke=(...args)=>run(process.execPath,[cli,...args]).stdout

function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'unified-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const dir=path.join(root,'one project')
  const file=name=>path.join(dir,name)
  const write=(name,data)=>fs.writeFileSync(file(name),typeof data==='string'?data:JSON.stringify(data))
  const read=name=>fs.readFileSync(file(name),'utf8')
  const go=(cmd,...args)=>invoke(cmd,dir,...args)
  function colors() {
    return spawnSync('ffmpeg',['-v','error','-i',file('build/render/final.mp4'),'-vf','scale=1:1',
      '-pix_fmt','rgb24','-f','rawvideo','-']).stdout
  }
  return {dir,file,write,read,go,colors}
}

test('standard tools expose the entire pinned catalogue',()=>{
  assert.equal(invoke('moves').trim().split('\n').length,112)
  assert.equal(invoke('styles').trim().split('\n').length,19)
  assert.match(invoke('tools'),/scripts\/35_moves.py/)
  assert.match(invoke('audit'),/Verified 419 files/)
})

test('one project combines both scene APIs, FX, word cues, physics and review',t=>{
  const {dir,write,read,go,colors}=fixture(t)
  go('new')
  assert.deepEqual(JSON.parse(read('style.json')),{})
  write('project.json',{width:320,height:180,fps:60,duration:1,bpm:120,alignment:'words.json',
    smoothing:.1,retime:[[0,0],['line:next',.6],[1,1]]})
  write('style.json',{palette:{bg:'#f00000',acc:'#0000ff'}})
  write('words.json',{lines:[{id:'one',orig_start:0,words:[{w:'Join',s:.08,e:.25}]}]})
  write('script.json',[
    {id:'one',at:0,subtitle:'Join',moves:[{id:'blurIn',text:'Join',size:24,x:160,y:80,at:'word:one:0'}]},
    {id:'next',at:.5,scene:'scenes/registered.js',transition:{type:'wipe',dur:.2}}
  ])
  write('scenes/film.js',`
    export async function setup({kit,FX,THREE}) {
      if(!THREE.Mesh || !kit.MK || !kit.STYLES || kit.S!==null) throw Error('bad setup')
      const ph=await FX.physics(kit,{dur:.25,bodies:[{type:'ball',x:10,y:15,r:3}]})
      if(ph.pose(0,.15).y<=15) throw Error('physics unavailable')
    }
    export function draw({ctx,kit,cue,w,h}) {
      if(kit.X!==ctx || kit.wordTime('one',0).s!==cue('word:one:0')) throw Error('wrong clock')
      ctx.fillStyle=kit.P.bg
      ctx.fillRect(0,0,w,h)
    }`)
  write('scenes/registered.js',`
    MOTION.scene({id:'next',setup(kit){this.ready=!!kit.stage3D},
      draw(t,lt,kit,frame){
        if(!this.ready || frame.cue('beat:1')!==.5 || !frame.m.camera || !kit.FX.blurIn)
          throw Error('missing integration')
        kit.X.fillStyle=kit.P.acc
        kit.X.fillRect(0,0,kit.W,kit.H)
      }})`)
  const input=motionInput(openProject(dir).data)
  assert.equal(input.timeline.vo[0].words[0].s,.08)
  go('render')
  go('verify')
  const rgb=colors()
  assert.ok(rgb[0]>210 && rgb[3*45+2]>210)
  assert.match(read('build/render/subtitles.srt'),/Join/)
  assert.equal(JSON.parse(read('build/render/qc.json')).frames,60)
})

test('existing scene projects use preview, draft, render and verify without rewriting sources',t=>{
  const {dir,file,write,read,go,colors}=fixture(t)
  fs.mkdirSync(file('scenes'),{recursive:true})
  const scenes=[{id:'a',start:0,end:.5},{id:'b',start:.5,end:1,transition:{type:'crossfade',dur:.2}}]
  write('project.json',{width:320,height:180,fps:30,scenes})
  for(const [id,color] of [['a','red'],['b','blue']])
    write('scenes/'+id+'.js',"MOTION.scene({id:'"+id+"',draw(t,lt,{X}){X.fillStyle='"+color+"';X.fillRect(0,0,320,180)}})")
  const source=read('project.json')
  go('check')
  go('preview','0.5','--safe')
  go('draft','0.2','0.8')
  assert.equal(JSON.parse(read('build/draft/qc.json')).frames,18)
  assert.equal(fs.existsSync(file('timeline.json')),false)
  write('timeline.json',{scenes,duration:1,vo:[]})
  const saved=read('timeline.json')
  fs.mkdirSync(file('vo'))
  ff('-f','lavfi','-i','sine=frequency=550:duration=1','-ar','48000',file('vo/vo_full.wav'))
  write('scene-edits.json',[{id:'a',at:0,subtitle:'A'},{id:'b',at:.4,transition:{type:'crossfade',dur:.2}}])
  go('render')
  go('verify')
  assert.equal(read('project.json'),source)
  assert.equal(read('timeline.json'),saved)
  assert.equal(fs.existsSync(file('script.json')),false)
  assert.match(read('build/render/review.html'),/"sceneSource":true/)
  assert.match(read('build/render/subtitles.srt'),/00:00:00,400/)
  assert.ok(Number.isFinite(Number(JSON.parse(read('build/render/qc.json')).lufs)))
  const rgb=colors()
  assert.ok(rgb[0]>200 && rgb[36]>80 && rgb[38]>80 && rgb.at(-1)>200)
  assert.equal(openProject(dir).data.duration,1)
})
