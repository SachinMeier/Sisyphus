import { recoveryPose } from './recovery.ts'
import * as T from 'three'
import { blackout, cameraDistance, coverDistance } from './restart.ts'
import { fallCues, fallPose } from './fall.ts'
import { seatedHades } from './kick.ts'
import { rollAway, summit as cues } from './summit.ts'
import { Figure } from './figure.ts'
import { projectHand } from './hand.ts'
import { clamp, lerp, smooth, paintings, texture, tablet, paper, type Painting } from './art.ts'
import { rock, shadow, hill, wheat, outcrops, tabletSoil, positionHill } from './land.ts'
import { centerHeight, gap, stoneRotation } from './stone.ts'
import { Simulation } from './sim.ts'

const PI = Math.PI
const V = T.Vector3
// Frame the longest trailing step once. Following individual feet or lateral
// weight transfers makes the entire hillside pulse with the stride.
export const climbCamera = { height: 3.09, distance: cameraDistance, target: 1.33, fov: 39 }
function card(map: T.Texture, geometry = new T.PlaneGeometry()) {
  return new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({ map, alphaTest: 0.46, side: T.DoubleSide }),
  )
}
function fallSprites(sheet: Painting) {
  // Crop to the ink bounds, aligning each drawing at ground level.
  return [
    [172, 2, 412, 672, 0.00257],
    [693, 66, 510, 596, 0.00256],
    [10, 763, 595, 408, 0.00272],
    [632, 913, 608, 234, 0.00294],
  ].map(([x, y, w, h, scale]) => {
    const c = paper(w, h)
    c.getContext('2d')!.drawImage(sheet, x, y, w, h, 0, 0, w, h)
    const geometry = new T.PlaneGeometry(w * scale, h * scale)
    geometry.translate(0, h * scale / 2, 0)
    return card(texture(c), geometry)
  })
}
function instructionStone(map: T.Texture) {
  const geometry = new T.PlaneGeometry(1, 1, 1, 24)
  const colors: number[] = []
  for (let i = 0; i < geometry.attributes.uv.count; i++) {
    const light = smooth(0.025, 0.164, geometry.attributes.uv.getY(i))
    colors.push(0.38 + 0.62 * light, 0.29 + 0.71 * light, 0.25 + 0.75 * light)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const slab = card(map, geometry)
  slab.material.vertexColors = true
  return slab
}
export async function createView(canvas: HTMLCanvasElement) {
  const images = await paintings()
  const gl = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  gl.setClearColor(0x070608)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(39, 1, 0.06, 90)
  const man = new Figure(images.hero, images['bracing-hand']),
    stone = rock(images.stone, man.grips[0].material.uniforms.pencil.value),
    land = hill(images.path),
    field = wheat(images.field)
  const edge = outcrops(images.stone),
    sun = new T.DirectionalLight(0xffddb6, 2.32)
  sun.position.set(-5, 7, 3)
  scene.add(edge.stones, sun, new T.HemisphereLight(0xb9bddc, 0x96613b, 1.5))
  const tablets = [false, true].map(right => instructionStone(tablet(images.slabs, right)))
  const mounds = [-1, 1].map(side => tabletSoil(land.material, side))
  scene.add(...mounds)
  const hades = seatedHades(images.hades, images.boot)
  const pivot = new T.Group()
  pivot.add(man.root)
  const fallen = fallSprites(images.fall)
  const body = shadow(),
    landing = [shadow(), shadow(), shadow()],
    feet = [shadow(), shadow()]
  scene.add(
    land,
    field,
    stone,
    pivot,
    ...fallen,
    body,
    ...landing,
    ...feet,
    ...tablets,
    hades.root,
  )
  const dust = new T.InstancedMesh(new T.IcosahedronGeometry(0.018, 0), new T.MeshBasicMaterial(), 66)
  const piece = new T.Object3D()
  for (let i = 0; i < 66; i++)
    dust.setColorAt(i, new T.Color([0xe8a64e, 0x895128, 0x533932, 0xe6b76b, 0x4f4041][i % 5]))
  dust.frustumCulled = false
  scene.add(dust)
  const fade = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { cut: { value: 0 } },
      vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=vec4(q,0.,1.);}`,
      fragmentShader: `varying vec2 q; uniform float cut;
    void main(){float v=dot(q,q);gl_FragColor=vec4(0.,0.,0., min(1.,cut*(1.+.069*v*v)));}`,
    }),
  )
  fade.frustumCulled = false
  fade.renderOrder = 999
  scene.add(fade)
  let ww = 0,
    hh = 0
  const opening = new Simulation()
  return (state: Simulation, time: number) => {
    const ending = state.mode === 'fall' ? fallCues(state) : state.mode === 'summit' ? cues : null
    const cut = ending ? blackout(state.t, ending) : 0
    // Change scenes only while fully black. The opening pose and camera
    // are identical on the last fade frame and the first playable frame.
    const gettingUp = ending && state.t >= ending.black
    const recoveryTime = ending ? state.t - ending.recovery : 0
    const recovery = gettingUp ? recoveryPose(recoveryTime) : undefined
    const s = recovery ? opening : state
    if (recovery && ending) time = state.t - ending.end
    if (ww !== canvas.clientWidth || hh !== canvas.clientHeight) {
      ww = canvas.clientWidth
      hh = canvas.clientHeight
      gl.setPixelRatio(Math.min(2, window.devicePixelRatio, Math.sqrt(3600000 / (ww * hh))))
      gl.setSize(ww, hh, false)
      camera.aspect = ww / hh
    }
    const aspect = camera.aspect
    const t = s.t,
      isFall = s.mode === 'fall',
      summit = s.mode === 'summit'
    const fall = isFall ? fallPose(s) : undefined
    const pose = fall && fall.frame >= 0 ? fallen[fall.frame] : undefined
    let travel = s.distance,
      roll = travel - s.rollback,
      sx = s.x,
      rx = s.rockX,
      rz = -gap + s.rollback,
      heroZ = 0,
      heroY = 0,
      by = 0
    let downhillRoll = 0,
      rest = 0,
      crumple = 0,
      loose = 0
    let camY = climbCamera.height
    const sight = new V(0, climbCamera.target, 0)
    let fov = climbCamera.fov
    let reveal = 0
    hades.root.visible = summit
    pivot.visible = !pose
    for (const sprite of fallen) sprite.visible = sprite === pose
    if (fall) {
      rest = smooth(0, 0.75, t)
      loose = smooth(0, 0.15, t)
      crumple = smooth(0, 0.38, t)
      rx += fall.across
      rz = -gap + fall.downhill
      roll = travel - fall.downhill
      sx += fall.slide
      heroZ = fall.back
    }
    if (summit) {
      const rock = rollAway(t)
      const elapsed = t - cues.rockKick
      reveal = smooth(cues.rockKick + 0.13, cues.clear, t)
      const narrow = clamp((0.91 - aspect) / 0.39)
      const hook = smooth(0, 0.57, t) * (1 - smooth(0, 0.64, elapsed))
      fov += narrow * (6 * hook + 4 * reveal)
      // Frame the knee before the boot clears the stone, then settle on the throne.
      const entrance = smooth(0, 0.65, t)
      sight.set(
        (0.46 + s.summitRockX) * entrance,
        lerp(climbCamera.target, 1.82, entrance),
        -2.53 * entrance,
      )
      fov += entrance * (4 - 2 * reveal)
      loose = smooth(0, 1, rock.release)
      by = rock.lift
      rz += rock.downhill
      downhillRoll = rock.roll
      heroY = -0.254 * Math.min(...s.legs.map(leg => smooth(0, 1, leg.lift)))
    }
    // Lower the lens along the centre line as the stone approaches.
    // The rock reaches the lens axis before the blackout begins.
    if (fall || summit) {
      const approach = smooth(0.29, 0.99, (rz + gap) / coverDistance)
      camY = lerp(camY, centerHeight, approach)
      sight.y = lerp(sight.y, centerHeight, approach)
      sight.x *= 1 - approach
    }
    if (recovery) {
      travel = recovery.travel
      rz = -gap + travel
      loose = recovery.loose
      const down = 1 - smooth(0.6, 2.82, recoveryTime)
      sight.y = lerp(climbCamera.target, 0.49, down)
      camY = lerp(climbCamera.height, 3.94, down)
    }
    const shift = clamp((1.31 - aspect) / 0.65)
    fov += shift * 16 + Math.max(0, 0.66 - aspect) * 65
    camera.fov = fov
    camera.position.set(0, camY, climbCamera.distance)
    camera.lookAt(sight)
    camera.updateProjectionMatrix()
    if (pose) {
      pose.position.set(sx, 0.018, heroZ)
      pose.quaternion.copy(camera.quaternion)
      pose.scale.x = s.fallSide || 1
    }
    const crest = positionHill(land, field, travel, s.length, time, reveal)
    field.material.uniforms.rollingStone.value.set(fall || summit ? rx : 100, rz)
    fade.visible = cut > 0
    fade.material.uniforms.cut.value = cut
    if (summit) hades.pose(t, s.summitRockX)
    stone.position.set(rx, centerHeight + by, rz)
    stone.quaternion.copy(stoneRotation(roll, summit ? s.summitRockX : rx, downhillRoll))
    const contact = pivot.visible ? 1 - smooth(0, 0.3, loose) : 0
    stone.material.uniforms.contact.value.set(
      contact * (1 - 0.85 * s.hands[0].clearance),
      contact * (1 - 0.85 * s.hands[1].clearance),
    )
    const pitch = recovery?.pitch ?? 0
    man.root.position.y = recovery ? -0.88 : 0
    pivot.position.set(sx, recovery?.height ?? (heroY - 0.024 * crumple), heroZ)
    pivot.rotation.x = -pitch
    if (!pose) man.pose(s, time, rest, crumple, loose, recovery)
    land.material.uniforms.boulder.value.set(rx, rz, by, smooth(0, 0.65, fall || summit ? rz + gap : 0))
    const spread = fall ? smooth(0.1, fall.impact, t) : 0
    body.position.set(sx + 0.17 * (1 - spread), 0.014, heroZ + 0.15 - 0.39 * spread)
    const prone = pitch / 1.21
    body.scale.set(1.44 + spread, 1.14 + 1.76 * prone, 1)
    body.material.opacity = 0.4 + 0.49 * (spread + prone)
    // Ground the heel, knee and leading forearm in the landing drawings.
    for (const patch of landing) patch.visible = !!pose
    if (pose && fall) {
      const contact = (i: number, x: number, depth: number, w: number, h: number, opacity: number) => {
        const patch = landing[i]
        patch.position.set(sx + (s.fallSide || 1) * x, 0.016, heroZ - depth)
        patch.scale.set(w, h, 1)
        patch.material.opacity = opacity
      }
      contact(0, -0.42 - 0.36 * spread, 0.06, 0.47, 0.29, 0.92)
      contact(1, -0.09, 0.09, 0.86, 0.47, spread)
      contact(2, 0.63, 0.39, 1.08, 0.48, smooth(0.3, fall.impact, t))
    }
    for (let i = 0; i < 2; i++) {
      const d = i * 2 - 1,
        foot = feet[i],
        obj = tablets[i]
      const heel = man.heels[i],
        wrist = man.grips[i].position
      foot.visible = !fall && (!recovery || recoveryTime >= 1.65)
      const heelZ = heel.z * Math.cos(pitch) - (heel.y - 0.88) * Math.sin(pitch)
      foot.position.set(sx + heel.x, 0.017, heelZ - 0.02)
      foot.scale.set(0.28, 0.32, 1)
      foot.material.opacity = 0.76 * (1 - smooth(0.115, 0.33, heel.y))
      stone.material.uniforms.palms.value[i].set(sx + wrist.x, wrist.y)
      projectHand(stone.material.uniforms.handUV.value[i], man.grips[i], sx)
      const tabletWidth = clamp((aspect - 0.83) * 1.65, 0.86, 1.14)
      let tabletX = clamp(aspect * 1.1, 1.19, 2.03),
        tz = -0.72
      if (aspect < 1.34) {
        tabletX = aspect * 1.043
        tz = -0.74
      }
      if (aspect < 0.97) {
        tabletX = 0.87
        tz = -0.06
      }
      if (aspect < 0.73) {
        tabletX = 0.665
        tz = 0.06
      }
      const size = aspect < 0.73 ? 0.68 : tabletWidth
      obj.visible = travel < 4.4
      const bank = smooth(1.25, 4.4, tabletX)
      const tilt = d * 0.075 * smooth(1.1, 2.02, tabletX)
      // Bury the bottom two centimetres so the uneven dirt crosses the face.
      const baseline = 0.44
      obj.position.set(d * tabletX, size * baseline * Math.cos(0.4) + 0.30 * bank, tz + travel)
      obj.scale.set(size, size, 1)
      obj.rotation.set(-0.4, -d * 0.1, tilt, 'YXZ')
      // The artwork has a narrow blank margin under the lowest pebbles.
      // Project its actual baseline onto the path, including the lean and yaw.
      const sole = new V(0, -baseline * size, 0).applyQuaternion(obj.quaternion)
      const along = new V(1, 0, 0).applyQuaternion(obj.quaternion)
      const base = land.material.uniforms.tabletFeet.value[i].set(
        obj.position.x + sole.x, -tz - sole.z, size, along.z / along.x,
      )
      const mound = mounds[i]
      mound.visible = obj.visible
      mound.position.set(base.x, 0, travel - base.y)
      mound.rotation.y = -Math.atan(base.w)
      mound.scale.setScalar(size)
    }
    edge.update(travel, crest, land.material.uniforms.tabletFeet.value)
    // Discrete grit follows a little ballistic arc, never a screen-space splash.
    const skid = isFall ? 0 : s.slip * (1 - rest),
      bang = fall && t >= fall.impact ? clamp(1 - (t - fall.impact) * 1.4) : 0
    const grind = summit
      ? smooth(0.18, 0.31, t - cues.rockKick) * (1 - smooth(1.23, 1.5, t - cues.rockKick))
      : clamp(Math.abs(s.speed) * 1.2 + (isFall ? 0 : s.rollbackSpeed)),
      spray = Math.max(skid, bang)
    dust.visible = spray > 0 || grind > 0.03
    if (dust.visible) {
      for (let i = 0; i < 66; i++) {
        const a = i * 1.135,
          r = 0.52 + 0.48 * Math.sin(i * 33.11),
          life = (time * 1.79 + i * 0.357) % 1
        const big = i < 41 && spray > 0
        const start = big ? sx + 0.24 * (fall ? s.fallSide : s.slipSide) : rx
        const size = big ? spray : grind * 0.49
        piece.position.set(
          start + Math.cos(a) * (0.16 + r * life * 0.53),
          0.014 + life * (1 - life) * 1.23 * r * size,
          (big ? heroZ : rz) + 0.04 + life * (r + 0.24) * 0.61,
        )
        piece.scale.setScalar((1 - life) * size * (0.48 + r))
        piece.rotation.set(a, time * 4 + a, a)
        piece.updateMatrix()
        dust.setMatrixAt(i, piece.matrix)
      }
      dust.instanceMatrix.needsUpdate = true
    }
    gl.render(scene, camera)
  }
}
