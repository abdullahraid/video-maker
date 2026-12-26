// A rotating torus knot, projected in perspective. Every strand is redrawn at t.
const tau = 2 * Math.PI
const {cos, sin} = Math
export function draw({ctx:c, w, h, motion:t, style, m}) {
  const phase = tau*t/5
  const camera = m.camera(t, [0,0,.92], [
    [0,2.4,14,-4,1.08], [1.65,3.8,-18,8,1.02], [3.25,5,0,0,.92]
  ])
  const r = Math.min(w,h)
  const glow = c.createRadialGradient(w*.52,h*.46,0,w*.5,h*.5,r*.95)
  style.field.forEach((v,i)=>glow.addColorStop(i/2,v))
  c.fillStyle=glow
  c.fillRect(0,0,w,h)
  m.through(c,camera,w/2,h/2,()=>{
    c.scale(r/1160,r/1160)
    c.globalCompositeOperation='lighter'
    const a=.52*sin(phase), b=.5+.38*cos(phase)
    for (let j=0;j<110;j++) {
      const u=j/109
      const angle=tau*u+phase
      const offset=cos(angle)*54
      const color=u*(style.hues.length-1)
      const k=Math.min(Math.floor(color),style.hues.length-2)
      const hue=m.mix(style.hues[k],style.hues[k+1]+(k===3?360:0),color-k)
      const grad=c.createLinearGradient(-230,-480,230,530)
      for(const q of [0,.28,.48,.7,1])
        grad.addColorStop(q,'hsla('+(hue+95*q)+',95%,'+(52+18*cos(q*19+angle))+'%,.7)')
      c.strokeStyle=grad
      c.lineWidth=.85+1.9*Math.pow(Math.max(0,cos(5*angle-phase)),12)
      c.globalAlpha=.45+.45*Math.pow(cos(3*angle),4)
      c.beginPath()
      for (let i=0;i<=640;i++) {
        const s=tau*i/640
        const l=3*s+phase+.62*(u-.5)
        const radius=264+105*cos(l)+offset
        const x=radius*cos(2*s), y=radius*sin(2*s), z=118*sin(l)+75*sin(angle+4*s)
        const xx=x*cos(a)-z*sin(a), zz=x*sin(a)+z*cos(a)
        const yy=y*cos(b)-zz*sin(b)
        const perspective=1400/(1400-y*sin(b)-zz*cos(b))
        c.lineTo((xx*.91+yy*.23)*perspective,(yy*1.54-xx*.32)*perspective)
      }
      c.stroke()
    }
  })
}
