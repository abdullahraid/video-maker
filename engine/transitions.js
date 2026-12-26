// Transition vocabulary adapted from video-ad-editor/motion/engine.js.
// Copyright (c) 2026 Majed Alzaabi. MIT license in upstream/LICENSE.
import {clamp,smooth,travel} from './motion.js'
export const types=['cut','crossfade','dip','flash','wipe','push','zoom','iris','blinds','glitch']

export function windows(beats,fps) {
  const events=[]
  for (const [i,b] of beats.entries()) {
    if (b.transition===undefined || b.transition===null) continue
    const tr=typeof b.transition==='string'?{type:b.transition}:b.transition
    if(!types.includes(tr.type)) throw Error('Unknown transition on '+b.id)
    if(tr.type==='cut') continue
    const dur=tr.dur??.4
    if(!i || !Number.isFinite(dur) || dur*fps<2) throw Error('Transition needs a previous beat and at least two frames')
    if(tr.dir && !['ltr','rtl','up','down'].includes(tr.dir)) throw Error('Invalid transition direction')
    if(tr.at && (!Array.isArray(tr.at) || tr.at.length!==2 || !tr.at.every(Number.isFinite))) throw Error('Invalid iris center')
    if(tr.n!=null && (!Number.isInteger(tr.n) || tr.n<1 || tr.n>256)) throw Error('Invalid blinds count')
    const half=dur*fps/2
    const start=b.frame-half, end=b.frame+half
    if(start<beats[i-1].frame || end>b.last || start<(events.at(-1)?.end??0)) throw Error('Overlapping transition at '+b.id)
    events.push({...tr,index:i,start,end})
  }
  return events
}

export function composite(c,a,b,u,tr,w,h) {
  c.save()
  const e=tr.ease==='linear'?u:travel(u)
  const incoming=u>=.5
  const place=(img,x=0,y=0,z=1)=>c.drawImage(img,x+(1-z)*w/2,y+(1-z)*h/2,w*z,h*z)
  const dir=tr.dir??'ltr', horizontal=dir==='ltr'||dir==='rtl'
  const sign=dir==='up'||dir==='rtl'?-1:1
  const source=incoming?b:a
  switch(tr.type) {
    case 'crossfade':
      place(a)
      c.globalAlpha=e
      place(b)
      break
    case 'dip':
    case 'flash':
      place(source)
      c.fillStyle=tr.color??(tr.type==='dip'?'black':'white')
      c.globalAlpha=1-Math.abs(2*e-1)
      c.fillRect(0,0,w,h)
      break
    case 'push': {
      const x=horizontal?sign*w:0, y=horizontal?0:sign*h
      place(a,x*e,y*e)
      place(b,x*(e-1),y*(e-1))
      break
    }
    case 'zoom':
      place(a,0,0,1+e*.55)
      c.globalAlpha=e
      place(b,0,0,.84+.16*e)
      break
    case 'wipe':
    case 'iris':
    case 'blinds': {
      place(a)
      c.beginPath()
      if (tr.type==='iris') {
        const [x,y]=tr.at??[w/2,h/2]
        c.arc(x,y,e*Math.hypot(Math.max(x,w-x),Math.max(y,h-y)),0,2*Math.PI)
      } else if (tr.type==='blinds') {
        const n=tr.n??8
        for(let i=0;i<n;i++) {
          const open=smooth(clamp(u*1.5-.5*i/n))
          c.rect(0,i*h/n,w,h/n*open)
        }
      } else if(horizontal) c.rect(sign>0?0:w*(1-e),0,w*e,h)
      else c.rect(0,sign>0?0:h*(1-e),w,h*e)
      c.save()
      c.clip()
      place(b)
      c.restore()
      if(tr.color && tr.bar>0 && u>0 && u<1) {
        c.strokeStyle=tr.color
        c.lineWidth=tr.bar
        c.stroke()
      }
      break
    }
    case 'glitch': {
      place(source)
      let seed=1+Math.floor(u*32)
      const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
      for(let i=0;i<16;i++) {
        const y=rand()*h, band=h*(.005+rand()*.05)
        c.save()
        c.beginPath()
        c.rect(0,y,w,band)
        c.clip()
        place(source,(rand()-.5)*w*.22*Math.sin(Math.PI*u))
        c.restore()
      }
      break
    }
    default: place(source)
  }
  c.restore()
}
