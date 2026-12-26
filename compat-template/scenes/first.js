// Temporary slate. Replace with this project's own drawing.
MOTION.scene({id:'first',draw(t,lt,{X,W,H}) {
  X.fillStyle='black'
  X.fillRect(0,0,W,H)
  X.fillStyle='white'
  X.fillRect(0,H-8,W*lt/1.5,8)
}})
