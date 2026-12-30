// A regular MOTION.scene module, composited with the preceding Canvas beat.
MOTION.scene({
  id:'turn',
  setup(kit) {
    const T=kit.THREE
    this.stage=kit.stage3D({camera:[0,0,9],samples:2})
    const ring=new T.TorusKnotGeometry(1.37,.33,180,24)
    this.mesh=new T.Mesh(ring,new T.MeshNormalMaterial())
    this.stage.scene.add(this.mesh)
  },
  draw(t,lt,kit,frame) {
    kit.X.fillStyle=kit.P.bg
    kit.X.fillRect(0,0,kit.W,kit.H)
    this.mesh.rotation.set(.65,frame.motion*1.6,t*.36)
    this.stage.draw()
  }
})
