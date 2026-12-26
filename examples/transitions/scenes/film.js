// Diagnostic board. The overlay stays legible while the two pictures move.
export function draw({ctx:c,w,h,t,beat,style}) {
  const phase=beat.index%2
  c.fillStyle=style.backgrounds[phase]
  c.fillRect(0,0,w,h)
  c.translate(w/2,h/2)
  c.rotate(t*.32+phase)
  c.strokeStyle=style.marks[phase]
  c.lineWidth=7
  for (let i=0;i<14;i++) {
    c.beginPath()
    const size=35+i*17
    if(phase) c.rect(-size,-size,size*2,size*2)
    else c.arc(0,0,size,0,Math.PI*2)
    c.stroke()
    c.rotate(.05)
  }
}
export function overlay({ctx:c,t,p}) {
  const index=Math.max(1,Math.min(p.beats.length-1,Math.floor(t+.5)))
  c.fillStyle='#111318'
  c.fillRect(24,24,235,54)
  c.font='bold 24px monospace'
  c.fillStyle='white'
  c.fillText(String(index).padStart(2,'0')+' / '+p.beats[index].id,39,59)
}
