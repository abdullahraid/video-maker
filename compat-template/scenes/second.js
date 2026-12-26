// Add a transition to this scene in project.json if the brief needs one.
MOTION.scene({id:'second',draw(t,lt,{X,W,H}) {
  X.fillStyle='white'
  X.fillRect(0,0,W,H)
  X.fillStyle='black'
  X.fillRect(0,H-8,W*lt/1.5,8)
}})
