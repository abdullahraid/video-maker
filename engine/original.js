import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {requireThat,local} from './project.js'

const base=fileURLToPath(new URL('../',import.meta.url))
const archive=path.join(base,'upstream/source.tar.gz')
const manifest=JSON.parse(fs.readFileSync(path.join(base,'upstream/inventory.json')))
const cache=path.join(base,'build','original')
const work=path.join(cache,manifest.commit)
const usage=`Original tools • video-maker original <action>
  new DIR                Create a clean project for the original motion engine
  verify                 Audit the bundled snapshot against the pinned source tree
  list                   Show callable upstream scripts
  path                   Prepare a working copy and print its location
  extract NEW_DIR        Unpack and audit an independent pristine copy
  render DIR ...         Forward to motion/render.js (original project format)
  moves ...              Forward to scripts/35_moves.py
  timeline DIR ...       Forward to motion/timeline.py
  audio DIR ...          Forward to motion/audio.py
  run relative/path ...  Run a bundled Python, JS or shell tool from video-ad-editor/`

function unpack(target) {
  requireThat(createHash('sha256').update(fs.readFileSync(archive)).digest('hex')===manifest.archiveSha256,
    'Archive digest mismatch')
  fs.mkdirSync(path.dirname(target),{recursive:true})
  fs.mkdirSync(target)
  const result=spawnSync('tar',['-xzf',archive,'-C',target],{encoding:'utf8'})
  requireThat(result.status===0,result.stderr||'tar required')
  const entries=fs.readdirSync(target,{recursive:true,withFileTypes:true}).filter(x=>!x.isDirectory())
  requireThat(entries.length===manifest.files.length,'Inventory size mismatch')
  for(const item of manifest.files) {
    const file=path.join(target,item.path)
    const stat=fs.lstatSync(file)
    requireThat(stat.isFile() && stat.size===item.size && !!(stat.mode&0o111)===(item.mode==='100755'),
      'Source file metadata mismatch '+item.path)
    const hash=createHash('sha1').update('blob '+stat.size+'\0').update(fs.readFileSync(file)).digest('hex')
    requireThat(hash===item.sha,'Content mismatch '+item.path)
  }
}

export function original([action,...args]) {
  if(!action || action==='help') return console.log(usage)
  if(action==='new') {
    requireThat(args.length===1,usage)
    const target=path.resolve(args[0])
    fs.mkdirSync(path.dirname(target),{recursive:true})
    fs.mkdirSync(target)
    fs.cpSync(path.join(base,'compat-template'),target,{recursive:true})
    console.log(target)
    return
  }
  if(action==='verify') {
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'source-check-'))
    try {unpack(path.join(tmp,'snapshot'))}
    finally {fs.rmSync(tmp,{recursive:true,force:true})}
    console.log('Verified',manifest.files.length,'files •',manifest.version,manifest.commit)
    return
  }
  if(action==='list') {
    for(const f of manifest.files) if(/^video-ad-editor\/(scripts|studio|motion)\/(?:review\/)?[^/]+\.(m?js|py|sh|swift)$/.test(f.path))
      console.log(f.path.slice('video-ad-editor/'.length))
    return
  }
  if(action==='extract') {
    requireThat(args.length===1,usage)
    unpack(path.resolve(args[0]))
    return console.log(path.resolve(args[0]))
  }
  const shortcuts={render:'motion/render.js',timeline:'motion/timeline.py',audio:'motion/audio.py',moves:'scripts/35_moves.py'}
  const file=action==='run'?args.shift():shortcuts[action]
  if(action!=='path') requireThat(typeof file==='string' && manifest.files.some(f=>f.path==='video-ad-editor/'+file),usage)
  toolkit()
  if(action==='path') return console.log(work)
  const exe={'.py':python(),'.js':process.execPath,'.mjs':process.execPath,'.sh':'bash','.swift':'swift'}[path.extname(file)]
  requireThat(exe,'Use original path for non-script assets')
  const script=local(path.join(work,'video-ad-editor'),file)
  const result=spawnSync(exe,[script,...args],{stdio:'inherit'})
  if(result.error) throw result.error
  process.exitCode=result.status ?? 1
}

export function toolkit() {
  if(!fs.existsSync(work)) {
    fs.mkdirSync(cache,{recursive:true})
    // Original scripts use CommonJS. Keep the archive and working files distinct.
    fs.writeFileSync(path.join(cache,'package.json'),'{"type":"commonjs"}\n')
    const tmp=fs.mkdtempSync(path.join(cache,'install-'))
    try {
      unpack(path.join(tmp,'source'))
      try {fs.renameSync(path.join(tmp,'source'),work)}
      catch(e) {if(!fs.existsSync(work)) throw e}
    } finally {fs.rmSync(tmp,{recursive:true,force:true})}
  }
  return path.join(work,'video-ad-editor')
}

export function python() {
  const venv=path.join(base,'build','python','bin','python3')
  return process.env.VIDEO_MAKER_PYTHON || (fs.existsSync(venv) ? venv : 'python3')
}
