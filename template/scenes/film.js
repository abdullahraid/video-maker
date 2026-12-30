// draw also receives kit, FX, THREE, cue and motion. See examples/handoff.
// Temporary timing slate. Replace this function with the project's visual design.
// The background is transparent wherever a footage clip is present.
export function draw({ctx, w, h, beat, u, style, images}) {
  if (beat.clip) return
  ctx.fillStyle = style.background ?? 'black'
  ctx.fillRect(0, 0, w, h)
  if (beat.image) {
    const img = images[beat.image]
    const scale = Math.min(w/img.width, h/img.height)
    ctx.drawImage(img, (w-img.width*scale)/2, (h-img.height*scale)/2, img.width*scale, img.height*scale)
    return
  }
  ctx.fillStyle = style.foreground ?? 'white'
  ctx.font = style.font ?? Math.min(w,h)/10 + 'px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(beat.text ?? '', w/2, h/2, w*.9)
  ctx.fillRect(0, h-6, w*u, 6)
}
