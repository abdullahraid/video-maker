import test from 'node:test'
import assert from 'node:assert/strict'
import {compile, srt} from '../engine/project.js'
import {camera,travel,retime} from '../engine/motion.js'

const project = {fps:60, width:1920, height:1080, duration:3}
test('aligned words, independent caption and speech, sample offsets',()=>{
  const p=compile({...project, audio:[{at:'word:b:0',file:'hit.wav',offset:-.12}]},
    [{id:'a',at:0,say:'first',subtitle:'أول'},{id:'b',text:'last'}],
    {lines:[{id:'b',orig_start:1.75,words:[{s:.25,e:.5,w:'last'}]}]})
  assert.equal(p.beats[0].last,105)
  assert.equal(p.audio[0].at,1.88)
  assert.equal(srt(p.captions),'1\n00:00:00,000 --> 00:00:01,750\nأول\n')
})
test('reject invalid timelines and unknown anchors',()=>{
  const a={id:'a',at:0}
  for (const lines of [[a,a],[a,{id:'b',at:.001}],[a,{id:'b',at:4}],[{...a,at:1}]])
    assert.throws(()=>compile(project,lines))
  assert.throws(()=>compile({...project,coverAt:'word:a:4'},[a]))
  assert.throws(()=>compile({...project,retime:[[0,2],[1,1]]},[a]))
})
test('smooth travel stays monotone with continuous velocity through overlaps',()=>{
  const cam=t=>camera(t,[0,0,1],[[0,2,100,0,2],[1.5,3,200,30,.5]])
  assert.deepEqual(cam(3),[200,30,.5])
  for(let i=0;i<1000;i++) assert.ok(travel(i/1000)<travel((i+1)/1000))
  const h=1e-5
  for (const t of [0,.64,1.36,1.5,2,3]) {
    const l=cam(t-h)[0],c=cam(t)[0],r=cam(t+h)[0]
    assert.ok(Math.abs((r-c)/h-(c-l)/h)<.01)
  }
  assert.ok(cam(2+h)[0]>cam(2)[0])
})
test('retime keeps exact anchors and can smooth only motion',()=>{
  const keys=[[0,0],[1,2],[2,3]]
  assert.equal(retime(1,keys),2)
  assert.ok(retime(1,keys,.3)<2)
  assert.equal(retime(1,[],.3),1)
})
test('transition coverage is symmetric and invalid overlaps fail early',()=>{
  const beats=[{id:'one',at:0},{id:'two',at:1,transition:'push'}]
  const [event]=compile(project,beats).transitions
  assert.deepEqual([event.start,event.end],[48,72])
  assert.throws(()=>compile(project,[...beats,{id:'three',at:1.3,transition:'wipe'}]))
  assert.throws(()=>compile(project,[beats[0],{...beats[1],transition:'missing'}]))
})
