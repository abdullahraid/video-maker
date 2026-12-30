// Simulation, camera and the text move in script.json share one timeline.
let balls
export async function setup({kit, FX, style}) {
  balls = await FX.physics(kit, {
    dur:2.3, floor:505, walls:[40,1040],
    bodies:Array.from({length:11}, (_,i)=>({
      type:'ball', x:100+i*88, y:95-(i%3)*90, r:32+i%3*7,
      restitution:.8, vy:95, vx:75*Math.sin(i), color:i%2 ? style.light : kit.P.acc
    }))
  })
}
export function draw({ctx, w, h, m, motion, kit}) {
  ctx.fillStyle=kit.P.bg
  ctx.fillRect(0,0,w,h)
  const pose=m.camera(motion,[540,304,1],[[0,2.25,540,310,1.08]])
  m.through(ctx,pose,w/2,h/2,()=>{
    ctx.fillStyle=kit.P.ink
    ctx.fillRect(65,505,950,3)
    balls.draw(ctx,motion)
  })
}
