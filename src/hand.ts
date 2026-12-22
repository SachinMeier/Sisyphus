import * as T from 'three'
import { clamp, smooth, texture, type Painting } from './art.ts'

// The drawing shows the back of a right hand. The carpal crease is the
// pivot. Artwork coordinates are in pixels and hand dimensions are in metres.
const wristX = 530, wristY = 1165, unit = 0.00016
const knuckles = [
  [390, 653], [541, 638], [669, 685], [789, 749], [217, 891],
  [325, 419], [518, 353], [701, 411], [861, 579], [153, 784],
]

// At a loaded fingertip the middle joint stands proud of the back of the
// hand and the last two segments turn down to the stone. Shorter fingers
// curl a little more. The thumb bears along its side, below the index.
//              root y, joint y, tip y, joint rise, tip draw-in (px)
const fingers = [
  [653, 419, 178, 0.012,  9],
  [638, 353,  86, 0.013,  5],
  [685, 411, 189, 0.014, -6],
  [749, 579, 419, 0.009, -8],
  [891, 784, 641, 0.008, 15],
]

function handGeometry(art: Painting) {
  // Use the distance to the silhouette to round each finger independently.
  // The narrow gaps are important when the hand is foreshortened.
  const { width, height } = art
  const alpha = art.getContext('2d')!.getImageData(0, 0, width, height).data
  const step = 10, w = Math.floor(width / step), h = 137
  const dist = new Float32Array(w * h)
  for (let j = 1; j < h; ++j) {
    for (let i = 1; i < w - 1; ++i) {
      const n = j * w + i
      if (alpha[4 * (j * width + i) * step + 3] > 127) {
        dist[n] = Math.min(1 + dist[n - w], 1 + dist[n - 1],
          1.414 + dist[n - w - 1], 1.414 + dist[n - w + 1])
      }
    }
  }
  for (let n = w * (h - 1) - 1; n > 0; --n) {
    if (dist[n]) dist[n] = Math.min(dist[n], 1 + dist[n + w], 1 + dist[n + 1],
      1.414 + dist[n + w - 1], 1.414 + dist[n + w + 1])
  }

  const pos: number[] = [], uv: number[] = [], faces: number[] = []
  const front = new Int32Array(w * h).fill(-1), back = front.slice()
  for (let j = 1; j < h; ++j) for (let i = 1; i < w - 1; ++i) {
    const n = j * w + i
    if (!(dist[n] || dist[n - 1] || dist[n + 1] || dist[n - w] || dist[n + w])) continue
    const x = i * step, y = j * step
    const breadth = smooth(480, 795, y)
    const radius = 0.0105 + 0.009 * breadth
    const section = Math.sqrt(1 - (1 - clamp(dist[n] * step * unit / radius)) ** 2)
    // Model a shallow arch from the fingertips to the heel of the hand,
    // then raise the individual joints above the extensor tendons.
    let relief = 0
    for (const [kx, ky] of knuckles)
      relief += 0.007 * Math.exp(-(((x - kx) / 66) ** 2 + ((y - ky) / 78) ** 2))
    const digit = x < 258 && y > 620 ? 4 : x < 426 ? 0 : x < 611 ? 1 : x < 786 ? 2 : 3
    const [root, joint, tip, rise, tuck] = fingers[digit]
    const bend = smooth(joint, tip, y)
    const arch = rise * smooth(root, joint, y) * (1 - bend)
    const shorten = (rise / unit) ** 2 / (joint - tip) * bend
    const bridge = 0.006 * smooth(450, 670, y) * (1 - smooth(720, 1110, y))
    const cuff = smooth(1130, 1360, y)
    const z = arch + bridge + 0.005 * breadth - 0.008 * cuff
    const vertex = (depth: number) => {
      uv.push(x / width, 1 - y / height)
      pos.push((x - wristX + tuck * bend) * unit * (1 - 0.13 * cuff),
        (wristY - y - shorten) * unit, depth)
      return pos.length / 3 - 1
    }
    front[n] = vertex(z + (radius + relief) * section)
    back[n] = dist[n] ? vertex(z - radius * section) : front[n]
  }
  for (let j = 1; j < h - 1; ++j) for (let i = 1; i < w - 1; ++i) {
    const n = j * w + i
    for (const layer of [front, back]) {
      const a = layer[n], b = layer[n + 1], c = layer[n + w], d = layer[n + w + 1]
      if (Math.min(a,b,c) >= 0) layer === front ? faces.push(a,c,b) : faces.push(a,b,c)
      if (Math.min(b,c,d) >= 0) layer === front ? faces.push(c,d,b) : faces.push(c,b,d)
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

export function bracingHands(art: Painting, skin: T.Texture) {
  const geo = handGeometry(art)
  const material = new T.ShaderMaterial({
    uniforms: { pencil: { value: texture(art) }, skin: { value: skin } },
    vertexShader: `varying vec2 ink, strokes, wrist; varying vec3 n;
      void main() {
        ink = uv;
        n = normalMatrix * normal;
        // Sample the same side of the original drawing as the adjoining arm.
        float side = sign(determinant(mat3(modelMatrix)));
        vec2 px = vec2(side/1024.,-1./1536.);
        vec2 center = vec2(509./1024.,1.);
        // Grain follows the hand in local space at the scale of the forearm.
        strokes = center + (vec2(307.,346.) + position.xy*vec2(620.,-700.))*px;
        // Match the bind position and 0.82 wrist scale used by the figure.
        wrist = center + (vec2(295.3,209.1) + position.xy*vec2(973.,-978.))*px;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `uniform sampler2D pencil, skin;
      varying vec2 ink, strokes, wrist; varying vec3 n;
      void main() {
        vec4 pigment = texture2D(pencil,ink);
        if (pigment.a < .47) discard;
        vec3 N = normalize(n);
        float light = max(0.,dot(N,normalize(vec3(-.52,.55,.86))));
        float turn = smoothstep(.05,.80,N.z);
        // The hand drawing already contains the large planes of light and shade.
        // Keep the bends readable without painting a second highlight over them.
        float value = (.86 + .18 * light) * (.78 + .22 * turn);
        vec3 paint = pigment.rgb * vec3(1.01,1.11,1.23) + vec3(.002,.008,.014);
        // Isolate the pencil marks from the underlying forearm muscle shapes.
        vec3 marks = sqrt(texture2D(skin,strokes).rgb) - sqrt(textureLod(skin,strokes,2.5).rgb);
        vec3 chalk = max(vec3(0.), sqrt(paint) + .89 * marks);
        vec4 cuff = texture2D(skin,wrist);
        float join = (1. - smoothstep(.236,.36,ink.y)) * cuff.a;
        gl_FragColor=vec4(mix(chalk * chalk * value, cuff.rgb, join),1.);
        #include <colorspace_fragment>
      }`,
  })
  return [-1, 1].map(side => {
    const mesh = new T.Mesh(geo, material)
    mesh.scale.x = side
    return mesh
  })
}

// Map the rock face back to the hand illustration for fingertip shadows.
export function projectHand(target: T.Matrix3, mesh: T.Mesh, sx: number) {
  mesh.updateMatrix()
  const m = mesh.matrix.elements
  // Bend shortens the finger shadow along the wrist-to-tip axis.
  const w = 1024 * unit, h = 1536 * unit * 0.975
  const u = wristX / 1024, v = 1 - wristY / 1536
  target.set(
    w*m[0], h*m[4], sx + m[12] - w*m[0]*u - h*m[4]*v,
    w*m[1], h*m[5], m[13] - w*m[1]*u - h*m[5]*v,
    0, 0, 1,
  ).invert()
}
