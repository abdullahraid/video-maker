import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {run,ff} from '../engine/media.js'
import {spawnSync} from 'node:child_process'

test('independent projects, mixed footage, captions, audio, draft and full export',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'movie-test-'))
  const cli=fileURLToPath(new URL('../video.mjs',import.meta.url))
  const dir=path.join(temp,'my edit')
  const go=(cmd,...args)=>run(process.execPath,[cli,cmd,dir,...args])
  const file=name=>path.join(dir,name)
  const json=(name,p)=>fs.writeFileSync(file(name),JSON.stringify(p))
  try {
    go('new')
    assert.throws(()=>go('new'))
    assert.deepEqual(JSON.parse(fs.readFileSync(file('style.json'))),{})
    ff('-f','lavfi','-i','color=blue:s=320x240:r=30:d=1','-c:v','libx264',file('assets/clip.mp4'))
    ff('-f','lavfi','-i','sine=frequency=1000:duration=1',file('assets/tone.wav'))
    json('project.json',{fps:60,width:320,height:180,duration:1,coverAt:.5,samples:2,
      audio:[{file:'assets/tone.wav',gainDb:-6},{file:'assets/tone.wav',at:'line:b',fadeOut:.05}]})
    json('script.json',[{id:'a',at:0,text:'A',subtitle:'One'},{id:'b',at:.25,clip:'assets/clip.mp4',in:.1},
      {id:'c',at:.75,text:'C',subtitle:'Three'}])
    go('preview','0.5','--safe')
    const still=spawnSync('ffmpeg',['-v','error','-i',file('build/preview/frame-000030.jpg'),
      '-vf','scale=1:1','-pix_fmt','rgb24','-f','rawvideo','-']).stdout
    assert.ok(still[2]>180)
    go('draft','0.1','0.9')
    go('render')
    go('verify')
    const qc=JSON.parse(fs.readFileSync(file('build/render/qc.json')))
    assert.equal(qc.frames,60)
    assert.ok(Number.isFinite(Number(qc.lufs)))
    assert.equal(JSON.parse(fs.readFileSync(file('build/draft/qc.json'))).frames,48)
    const rgb=spawnSync('ffmpeg',['-v','error','-i',file('build/render/final.mp4'),
      '-vf','scale=1:1','-pix_fmt','rgb24','-f','rawvideo','-']).stdout
    const blue=i=>rgb[i*3+2]>220 && rgb[i*3]<25
    assert.deepEqual([14,15,44,45].map(blue),[false,true,true,false])
    assert.match(fs.readFileSync(file('build/render/subtitles.srt'),'utf8'),/Three/)
  } finally {fs.rmSync(temp,{recursive:true,force:true})}
})

test('all transition modes render and footage is composited on both sides',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'transition-test-'))
  const cli=fileURLToPath(new URL('../video.mjs',import.meta.url))
  const dir=path.join(temp,'test')
  try {
    run(process.execPath,[cli,'new',dir])
    const file=name=>path.join(dir,name)
    const types=['cut','crossfade','dip','flash','wipe','push','zoom','iris','blinds','glitch']
    const script=['start',...types].map((id,i)=>({
      id,at:i*.3,clip:i===1?'assets/test.mp4':undefined,
      transition:i?{type:id,dur:.2}:undefined
    }))
    fs.writeFileSync(file('project.json'),JSON.stringify({width:160,height:90,fps:30,duration:3.3,
      motionBlur:{transitions:true,samples:4}}))
    fs.writeFileSync(file('script.json'),JSON.stringify(script))
    ff('-f','lavfi','-i','color=blue:s=160x90:r=30:d=1','-c:v','libx264',file('assets/test.mp4'))
    run(process.execPath,[cli,'render',dir])
    const rgb=spawnSync('ffmpeg',['-v','error','-i',file('build/render/final.mp4'),
      '-vf','scale=1:1','-pix_fmt','rgb24','-f','rawvideo','-']).stdout
    assert.equal(rgb.length,99*3)
    const blue=i=>rgb[i*3+2]
    assert.ok(blue(14)>205 && blue(18)>85 && blue(18)<180 && blue(23)<60)
    assert.ok(blue(36)>225)
  } finally { fs.rmSync(temp,{recursive:true,force:true}) }
})
