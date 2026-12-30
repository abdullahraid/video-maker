import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {run,ff} from '../engine/media.js'
import {compile} from '../engine/project.js'
import {previewTimes} from '../engine/production.js'

const repo=fileURLToPath(new URL('../',import.meta.url))
const cli=path.join(repo,'video.mjs')
const invoke=(...args)=>run(process.execPath,[cli,...args]).stdout

function fixture(t) {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'production-'))
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}))
  const dir=path.join(temp,'my project')
  const file=name=>path.join(dir,name)
  const write=(name,data)=>fs.writeFileSync(file(name),typeof data==='string'?data:JSON.stringify(data))
  const read=name=>fs.readFileSync(file(name),'utf8')
  const report=()=>JSON.parse(read('build/production.json'))
  const go=(cmd,...args)=>invoke(cmd,dir,...args)
  return {dir,file,write,read,report,go}
}

test('discovery files point to one runnable guide',()=>{
  const workflow=fs.readFileSync(path.join(repo,'SKILL.md'),'utf8')
  assert.equal(invoke('workflow'),workflow)
  for(const name of ['AGENTS.md','CLAUDE.md','GEMINI.md','.github/copilot-instructions.md',
    '.cursor/rules/video-maker.mdc','.windsurf/rules/video-maker.md','README.md'])
    assert.match(fs.readFileSync(path.join(repo,name),'utf8'),/SKILL\.md/)
})

test('preview frames include endpoints, cover, beats and transition edges',()=>{
  const p=compile({width:320,height:180,fps:60,duration:2,coverAt:.2},[
    {id:'a',at:0},{id:'b',at:1,transition:{type:'wipe',dur:.2}}])
  assert.deepEqual(previewTimes(p).map(t=>Math.round(t*60)),[0,12,29,54,60,66,89,119])
})

test('brief input stays private and an unedited starter cannot pass production',t=>{
  const {dir,go,read,report,file}=fixture(t)
  const brief='طلب تجريبي\nPrivate details & "quotes"'
  const result=spawnSync(process.execPath,[cli,'new',dir,'--brief','-'],{input:brief,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  assert.ok(read('BRIEF.md').includes(brief))
  assert.throws(()=>go('new','--brief','overwrite'))
  assert.throws(()=>go('produce'),/timing slate/)
  assert.equal(report().status,'failed')
  assert.equal(report().stage,'check')
  assert.ok(!fs.existsSync(file('build/delivery')))
  assert.throws(()=>go('produce','--draft-only','--final-only'),/only one production phase/)
})

test('unattended build packages only public outputs and protects the last delivery on failure',t=>{
  const {go,file,read,write,report}=fixture(t)
  go('new','--brief','A short animated study')
  assert.ok(read('BRIEF.md').includes('A short animated study'))
  write('project.json',{width:320,height:180,fps:30,duration:1,delivery:{voice:true,subtitles:true,caption:true},
    audio:[{role:'voice',file:'assets/test.wav'}]})
  ff('-f','lavfi','-i','sine=frequency=550:duration=1','-ar','48000',file('assets/test.wav'))
  write('scenes/film.js',"export function draw({ctx,t}) {ctx.fillStyle='white';ctx.fillRect(200*t,10,40,40)}")
  write('script.json',[{id:'one',at:0,say:'Line',subtitle:'Line'},{id:'two',at:.5}])
  write('caption.txt','Public copy')
  go('produce')
  assert.equal(report().status,'verified')
  assert.deepEqual(report().completed,['check','preview','draft','render','verify','package'])
  assert.deepEqual(fs.readdirSync(file('build/delivery')).sort(),['caption.txt','cover.jpg','final.mp4','subtitles.srt'])
  assert.ok(fs.existsSync(file('build/draft/review.html')))
  assert.ok(fs.existsSync(file('build/preview/frame-000029.jpg')))
  assert.equal(read('build/delivery/caption.txt'),'Public copy')
  write('caption.txt','')
  assert.throws(()=>go('produce','--final-only'),/caption.txt is empty/)
  assert.equal(report().status,'failed')
  assert.equal(read('build/delivery/caption.txt'),'Public copy')
})

test('partial draft and final use current project inputs and omit empty sidecars',t=>{
  const {go,file,write,report}=fixture(t)
  go('new')
  const config={width:320,height:180,fps:30,duration:.5}
  write('project.json',{...config,delivery:{voice:true,subtitles:true}})
  write('script.json',[{id:'motion',at:0}])
  write('scenes/film.js',"export function draw({ctx,t}) {ctx.fillStyle='red';ctx.fillRect(t*30,0,50,50)}")
  go('produce','--draft-only')
  assert.equal(report().status,'draft')
  assert.equal(report().missing.length,2)
  assert.ok(!fs.existsSync(file('build/delivery')))
  assert.throws(()=>go('produce','--final-only'),/Missing narration/)
  write('project.json',config)
  go('produce','--final-only')
  assert.deepEqual(report().completed,['check','render','verify','package'])
  assert.deepEqual(fs.readdirSync(file('build/delivery')).sort(),['cover.jpg','final.mp4'])
})
