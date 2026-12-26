import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright-core'
import {local} from './project.js'

export const launch = () => chromium.launch({
  executablePath:process.env.CHROME || undefined,
  args:['--disable-gpu', '--force-color-profile=srgb']
})

export async function canvas(browser, root, data, width, height, samples, guides) {
  const page = await browser.newPage({serviceWorkers:'block'})
  // A virtual origin supports native ES modules without opening a listening port.
  const origin = 'https://project.invalid'
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    try {
      if (url.pathname === '/') return await route.fulfill({contentType:'text/html',
        body:'<!doctype html><meta charset="utf-8"><canvas></canvas>'})
      const name = decodeURIComponent(url.pathname.slice(1))
      const file = ['motion.js','transitions.js'].includes(name) ? fileURLToPath(new URL('./'+name, import.meta.url)) : local(root, name)
      return await route.fulfill({path:file})
    } catch { return route.abort() }
  })
  await page.goto(origin)
  await page.evaluate(async ({p, width, height, samples, guides}) => {
    const m = await import('/motion.js')
    const {composite} = await import('/transitions.js')
    const film = await import('/scenes/film.js')
    if (typeof film.draw !== 'function') throw Error('Export draw() from scenes/film.js')
    for (const {file, family, weight='normal', style='normal'} of p.fonts ?? []) {
      const face = new FontFace(family, 'url(' + JSON.stringify(file) + ')', {weight:String(weight), style})
      document.fonts.add(await face.load())
    }
    await document.fonts.ready
    const images = {}
    for (const [id, file] of Object.entries(p.images ?? {})) {
      const img = new Image()
      img.src = file
      await img.decode()
      images[id] = img
    }
    const canvas = document.querySelector('canvas')
    canvas.width = width * samples
    canvas.height = height * samples
    const ctx = canvas.getContext('2d', {willReadFrequently:true})
    const {width:w, height:h, style} = p
    const cue = name => {
      if (!Object.hasOwn(p.cues,name)) throw Error('Unknown cue ' + name)
      return p.cues[name]
    }
    const layer=()=>{
      const el=document.createElement('canvas')
      el.width=canvas.width
      el.height=canvas.height
      return el.getContext('2d',{willReadFrequently:true})
    }
    const a=layer(), b=layer(), sample=layer()
    function clear(c) {
      c.reset()
      c.scale(canvas.width/w,canvas.height/h)
      c.imageSmoothingQuality='high'
    }
    function args(c,beat,frame) {
      const t=frame/p.fps, lt=(frame-beat.frame)/p.fps
      return {ctx:c,w,h,frame,t,lt,beat,p,images,style,cue,m,
        subtitle:p.captions.find(s=>t>=s.start && t<s.stop)?.text??'',
        u:m.clamp((frame-beat.frame)/(beat.last-beat.frame)),
        art:m.retime(t,p.anchors),motion:m.retime(t,p.anchors,p.smoothing)}
    }
    function paint(c,beat,f,backdrop) {
      clear(c)
      if (backdrop) c.drawImage(backdrop,0,0,w,h)
      c.save()
      film.draw(args(c,beat,f))
      c.restore()
    }
    window.frame = async (frame,cover,tr,backgrounds)=>{
      const beat=p.beats.find(b=>b.last>frame)
      const t=frame/p.fps
      const mb=p.motionBlur
      const blur=mb && ((tr && mb.transitions) || beat.blur || mb.ranges?.some(([x,y])=>t>=x && t<y))
      const n=blur?(mb.samples??4):1
      const bg=await Promise.all(backgrounds.map(async src=>{
        if(!src) return null
        const image=new Image()
        image.src='data:image/png;base64,'+src
        await image.decode()
        return image
      }))
      clear(ctx)
      if (cover && film.cover) film.cover(args(ctx,beat,frame))
      else {
        for(let i=0;i<n;i++) {
          const f=frame+((i+.5)/n-.5)*(mb?.shutter??.5)
          const target=n>1?sample:ctx
          if(tr) {
            paint(a,p.beats[tr.index-1],f,bg[0])
            paint(b,p.beats[tr.index],f,bg[1])
            clear(target)
            composite(target,a.canvas,b.canvas,m.clamp((f-tr.start)/(tr.end-tr.start)),tr,w,h)
          } else paint(target,beat,Math.max(beat.frame,Math.min(f,beat.last-1e-6)))
          if(n>1) {
            ctx.save()
            ctx.globalCompositeOperation='lighter'
            ctx.globalAlpha=1/n
            ctx.drawImage(sample.canvas,0,0,w,h)
            ctx.restore()
          }
        }
        if(film.overlay) film.overlay(args(ctx,beat,frame))
      }
      if (guides) {
        const [left, top, right, bottom] = p.safe ?? [.05,.05,.05,.05]
        ctx.save()
        ctx.strokeStyle = '#ff00ff'
        ctx.lineWidth = 2
        ctx.setLineDash([12,8])
        ctx.strokeRect(left*w, top*h, (1-left-right)*w, (1-top-bottom)*h)
        ctx.restore()
      }
      return canvas.toDataURL('image/png').split(',')[1]
    }
  }, {p:data, width, height, samples, guides})
  // During an overlap the compositor needs both selected clips, including
  // held edge frames. Never reveal material outside the specified selects.
  const held=new Map()
  function background(beat,frame) {
    if(!beat.clip) return null
    const index=Math.max(beat.frame,Math.min(frame,beat.last-1))
    if(held.get(beat.id)?.index===index) return held.get(beat.id).image
    const time=(beat.in??0)+(index-beat.frame)/data.fps
    const decode=spawnSync('ffmpeg',['-v','error','-ss',String(time),'-i',local(root,beat.clip),
      '-vf','scale='+width+':'+height+':force_original_aspect_ratio=increase:flags=lanczos,crop='+width+':'+height,
      '-frames:v','1','-c:v','png','-f','image2pipe','-'],{maxBuffer:64*1024*1024})
    if(!decode.stdout?.length) {
      if(index===beat.last-1 && index>beat.frame) return background(beat,index-1)
      throw Error('Cannot read overlap frame from '+beat.clip)
    }
    const image=decode.stdout.toString('base64')
    if(index===beat.frame || index===beat.last-1) held.set(beat.id,{index,image})
    return image
  }
  return async (frame,cover=false)=>{
    const tr=data.transitions.find(e=>e.start<=frame && frame<e.end)
    const bg=tr?[background(data.beats[tr.index-1],frame),background(data.beats[tr.index],frame)]:[]
    return Buffer.from(await page.evaluate(args=>window.frame(...args),[frame,cover,tr,bg]),'base64')
  }
}
