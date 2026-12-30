import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {local} from './project.js'
import {toolkit} from './original.js'
import {motionInput} from './workflow.js'

// All projects share a local browser origin, the pinned scene API and a
// single timeline. Only resources from the project and toolkit are served.
export async function stage(page,root,data,scale) {
  const origin='https://project.invalid'
  const library=toolkit()
  const {project,timeline}=motionInput(data)
  const blank=timeline.scenes.filter(s=>s.file==='__canvas__.js').map(s=>s.id)
  const registrations='for(const id of '+JSON.stringify(blank)+') MOTION.scene({id,draw(){}})'
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin) return route.abort()
    try {
      const name=decodeURIComponent(url.pathname.slice(1))
      const js=body=>route.fulfill({contentType:'text/javascript',body})
      if(name==='proj/project.json') return route.fulfill({json:project})
      if(name==='proj/timeline.json') return route.fulfill({json:timeline})
      if(name==='proj/__canvas__.js') return js(registrations)
      if(name==='motion/engine.js') {
        // Expose the current drawing surface to effects and stage3D. Append
        // only in memory so the pinned library remains byte-for-byte intact.
        const engine=fs.readFileSync(local(library,name),'utf8')
        return js(engine+'\nM.bindSurface = (sc,X) => { CUR.scene=sc; CUR.X=G.X=X; return sc.ctx }\n')
      }
      if(['motion.js','transitions.js'].includes(name))
        return js(fs.readFileSync(fileURLToPath(new URL('./'+name,import.meta.url)),'utf8'))
      if(name.startsWith('motion/')||name.startsWith('scripts/')) {
        const file=local(library,name)
        return route.fulfill({path:file})
      }
      const resource=name.startsWith('proj/')?name.slice(5):name
      return await route.fulfill({path:local(root,resource)})
    } catch { return route.fulfill({status:404,body:'Missing local resource'}) }
  })
  await page.goto(origin+'/motion/engine.html?render=1&scale='+scale)
  await page.waitForFunction(()=>window.MOTION?.ready||window.MOTION?.error,null,{timeout:30000})
    .catch(e=>{throw Error(errors[0]??e.message)})
  await page.evaluate(()=>{
    if(MOTION.error) throw Error(MOTION.error)
    if(!window.FX||!window.MK||!window.STYLES) throw Error('Incomplete motion library')
    for(const item of MOTION.state.tl.scenes)
      if(!MOTION.state.scenes.some(s=>s.id===item.id)) throw Error('Scene did not register '+item.id)
  })
}
