import * as T from 'three'
import { paper, texture, clamp, smooth, type Painting } from './art.ts'
import { stoneRadius } from './stone.ts'
export function rock(art: Painting, handInk: T.Texture) {
  const g = new T.IcosahedronGeometry(1, 45)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const n = stoneRadius(x, y, z)
    p.setXYZ(i, x * n, y * n, z * n)
  }
  g.computeVertexNormals()
  const map = texture(art)
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping
  const material = new T.ShaderMaterial({
    uniforms: { rock: { value: map }, palms: { value: [new T.Vector2(), new T.Vector2()] },
      handUV: { value: [new T.Matrix3(), new T.Matrix3()] }, handInk: { value: handInk },
      contact: { value: new T.Vector2() } },
    vertexShader: `varying vec3 pos, norm, radial, world;
    void main(){
      pos=position;norm=mat3(modelMatrix)*normal;radial=mat3(modelMatrix)*normalize(position);
      world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec3 pos, norm, radial, world;
    uniform sampler2D rock;
    uniform vec2 palms[2];
    uniform mat3 handUV[2];
    uniform sampler2D handInk;
    uniform vec2 contact;
    void main(){
      vec3 uv=pos*.375+.5;
      vec3 p=pow(abs(normalize(pos)),vec3(5.)); p/=dot(p,vec3(1.));
      vec3 chalk=texture2D(rock,uv.xy).rgb*p.z+texture2D(rock,uv.zy).rgb*p.x+texture2D(rock,uv.xz).rgb*p.y;
      vec3 n=normalize(mix(radial,norm,.52));
      float l=dot(n,normalize(vec3(-.77,1.,.35)));
      float d=.14+.71*smoothstep(-.53,.91,l)+.15*max(l,0.);
      float reflected=pow(max(0.,-radial.y),4.)*.052;
      vec3 c=chalk*(d*vec3(.77,.79,.92)+vec3(.02,.02,.047))+reflected*vec3(1.,.60,.29);
      c+=vec3(.14,.083,.036)*pow(max(0.,l),6.);
      // Paint the contact shade on the stone, never in front of the fingers.
      for(int i=0;i<2;i++){
        vec2 q=(world.xy-palms[i]-vec2(.012,.058))/vec2(.125,.174);
        c*=1.-contact[i]*.38*(1.-smoothstep(.04,1.,dot(q,q)));
        if(contact[i]>0. && dot(q,q)<1.8){
          vec2 st=(handUV[i]*vec3(world.xy-vec2(.008,-.008),1.)).xy;
          float shade=textureLod(handInk,st,4.8).a*smoothstep(.12,.24,st.y);
          c*=1.-contact[i]*.65*shade;
        }
      }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  })
  return new T.Mesh(g, material)
}
function shadowMap() {
  const c = paper(128, 128),
    ctx = c.getContext('2d')!,
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 63)
  grad.addColorStop(0, '#1b1022')
  grad.addColorStop(0.38, 'rgba(32,19,38,.84)')
  grad.addColorStop(0.72, 'rgba(38,22,40,.48)')
  grad.addColorStop(1, 'rgba(40,20,23,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  return texture(c)
}
export function shadow() {
  const m = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: shadowMap(), transparent: true, depthWrite: false }),
  )
  m.rotation.x = -Math.PI / 2
  return m
}
// Loose chips at the tablet feet. Each triplet gives the lateral offset,
// distance toward the viewer and radius in units of the tablet's width.
const chips = [
  [-.49,.032,.052],[-.44,.078,.023],[-.39,.044,.064],[-.32,.032,.034],
  [-.25,.108,.022],[-.19,.064,.014],[-.028,.092,.028],[.028,.128,.016],
  [.18,.078,.022],[.31,.069,.046],[.404,.052,.057],[.48,.091,.026],
] as const

// Packed earth rises against the face and spills out around the corners.
// Use the same profile for the mound and the small stones resting on it.
function soilHeight(x: number, z: number, side: number) {
  const u = x + side * 0.73
  const ridge = 0.016 + 0.017 * Math.sin(19 * u) + 0.007 * Math.sin(47 * u)
  const end = Math.max(0, Math.abs(x) - 0.41)
  const radius = Math.hypot(end, z - ridge)
  const width = 0.16 + 0.038 * Math.cos(15 * u) + 0.022 * Math.sin(34 * u + 23 * z)
  const height = 0.025 + 0.023 * smooth(0, 0.26, Math.abs(x))
    + 0.012 * Math.sin(21 * u) + 0.008 * Math.cos(43 * u - 16 * z)
  return height * (1 - smooth(0, width, radius))
}

export function tabletSoil(material: T.ShaderMaterial, side: number) {
  const g = new T.PlaneGeometry(1.38, 0.58, 128, 48)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  let seed = side < 0 ? 153 : 331
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 0.007 * (rnd() - 0.5)
    const z = p.getZ(i) + 0.008 * (rnd() - 0.5)
    const h = soilHeight(x, z, side)
    // Sink the perimeter into the path and break up the crest with clods.
    p.setXYZ(i, x, h * (0.86 + 0.28 * rnd()) - 0.009, z)
  }
  g.computeVertexNormals()
  return new T.Mesh(g, material)
}

export function hill(art: Painting) {
  const map = texture(art)
  map.wrapS = T.MirroredRepeatWrapping
  map.wrapT = T.RepeatWrapping
  const mat = new T.ShaderMaterial({
    uniforms: {
      soil: { value: map },
      shadowInk: { value: shadowMap() },
      boulder: { value: new T.Vector4(100, 0, 0, 0) },
      tabletFeet: { value: [new T.Vector4(), new T.Vector4()] },
      chips: { value: chips.map(([x, z, r]) => new T.Vector3(x, z, r)) },
      travel: { value: 0 },
      crest: { value: 0 },
      climbLength: { value: 1 },
      reveal: { value: 0 },
    },
    vertexShader: `varying vec3 loc;varying float relief;uniform float travel;
    void main(){
      loc=(modelMatrix*vec4(position,1.)).xyz;
      relief=dot(normal,normalize(vec3(-.7,1.,.24)));
      float x=abs(loc.x);float s=travel-loc.z;
      float bed=smoothstep(1.25,4.4,x)*(.34+.097*sin(s*2.2+loc.x)+.063*cos(s*4.3+loc.x*3.));
      bed+=.045*max(0.,x-4.);
      bed+=.024*pow(max(0.,-loc.z-4.),2.);
      gl_Position=projectionMatrix*viewMatrix*vec4(loc+vec3(0.,bed,0.),1.);
    }`,
    fragmentShader: `varying vec3 loc;varying float relief;uniform sampler2D soil;uniform float travel,crest,climbLength,reveal;
    uniform sampler2D shadowInk;
    uniform vec4 boulder;
    uniform vec4 tabletFeet[2];
    uniform vec3 chips[${chips.length}];
    vec3 soilAt(float u,float v,float overlap){
      float join=abs(fract(v+.5)-.5);
      return mix(texture2D(soil,vec2(u,v+.5)).rgb,texture2D(soil,vec2(u,v)).rgb,
                 smoothstep(.016,overlap,join));
    }
    vec3 packedEarth(vec3 paint){
      // Soften the painted gold highlights while keeping the ruts and grit.
      float luma=dot(paint,vec3(.213,.715,.072));
      return mix(paint,vec3(luma),.32)*vec3(.27,.215,.205)/(1.+.6*luma);
    }
    void main(){
      float s=travel-loc.z;
      float x=loc.x;
      float edge=crest-s-.13*sin(x*3.)-.06*cos(x*6.)-.03*sin(15.*x);
      if(edge<0.)discard;
      float ax=abs(x);
      float sway=sin(s*1.38)*.074+sin(s*.47-.76)*.11;
      float t=(x+sway)*(.16+.009*sin(.82*s));
      // Cover each end of the painting with a staggered strip from its
      // interior. A mirrored repeat folds the painted stalks into chevrons.
      float v=s*.227+.24+.021*sin(3.*x+.52*s);
      float overlap=.095+.027*sin(7.*x+s)+.016*sin(18.*x+2.*s);
      vec3 c=soilAt(t+.5,v,overlap);
      c=mix(packedEarth(c),c,smoothstep(.20,.28,abs(t)));
      // Continue the painted margin at a smaller scale under the deeper
      // field. Stagger each repeat rather than stretching the outer edge.
      float verge=smoothstep(.32,.485,abs(t)+.013*sin(4.*s+x));
      if(verge>0.){
        float q=abs(t)*1.65+.015*sin(3.*s);
        float u1=.5+sign(t)*(.283+mod(q,.2));
        float u2=.5+sign(t)*(.283+mod(q+.1,.2));
        float w=smoothstep(.01,.065,abs(mod(q+.1,.2)-.1));
        vec3 straw=mix(soilAt(u2,v*1.5+.19,overlap),soilAt(u1,v*1.5,overlap),w);
        c=mix(c,.79*straw,verge);
      }
      // Keep the painted straw in shadow below the standing ears.
      float bank=smoothstep(.194,.325,abs(t));
      c*=mix(vec3(1.),vec3(.55,.62,.72),bank);
      // The ground itself receives the shadow. Each footprint starts at
      // the visible bottom of the tilted illustration, in hill coordinates.
      for(int i=0;i<2;i++){
        vec4 foot=tabletFeet[i];
        vec2 q=vec2(x-foot.x,foot.y-s)/foot.z;
        q.y-=foot.w*q.x;
        if(abs(q.x)<1.1 && abs(q.y)<.85){
          float grit=.018*sin(44.*x+13.*s)+.012*sin(89.*s-31.*x);
          vec2 bedOffset=vec2(max(0.,abs(q.x)-.36),q.y+.04);
          float soilMask=1.-smoothstep(.11,.41,length(bedOffset*vec2(1.,.86))+grit);
          float rise=loc.y/foot.z;
          vec3 dirt=packedEarth(soilAt(.5+.27*q.x,v+.12*sign(x)-.28*q.y+.45*rise,overlap));
          c=mix(c,dirt*vec3(.70,.61,.54),soilMask);
          vec2 castOffset=vec2(max(0.,abs(q.x-.08)-.30),q.y-.036);
          float castShade=1.-smoothstep(.02,.34,length(castOffset*vec2(.94,1.15))+grit*.36);
          vec2 joint=vec2(max(0.,abs(q.x)-.395),q.y+.013);
          float contact=1.-smoothstep(.016,.124,length(joint)+grit*.22);
          c*=mix(vec3(1.),vec3(.30,.25,.31),castShade);
          c*=mix(vec3(1.),vec3(.17,.15,.20),contact);
          // The raised lip catches light above the narrow contact shadow.
          float mound=smoothstep(.0,.018,rise);
          vec3 earth=mix(dirt,vec3(dirt.g),.24)*vec3(.47,.34,.31);
          earth*=.38+.62*smoothstep(-.015,.047,q.y+.4*rise);
          c=mix(c,earth*(.21+.85*max(0.,relief)),mound);
          if(abs(q.x)<.65 && abs(q.y)<.2){
            float nearest=2.;
            for(int j=0;j<${chips.length};j++){
              vec2 p=(vec2(sign(foot.x)*q.x,q.y)-chips[j].xy)/chips[j].z;
              p-=vec2(.16*sign(foot.x),.10);
              nearest=min(nearest,dot(p,p));
            }
            c*=.16+.84*smoothstep(.43,2.45,nearest);
          }
        }
      }
      // Shade each point by its position on the hill. Both the cut straw
      // and the upright ears darken toward the outside of the bank.
      float f=smoothstep(1.8,5.6,ax);
      float shade=.49*clamp(s/climbLength,0.,1.)+.46*reveal;
      float light=.96+.072*cos(s*.63+x*1.21)+.047*sin(x*2.4-.71*s);
      light*=1.-smoothstep(1.3,4.5,ax)*.21;
      light*=1.-.23*shade-.12*f;
      c=c*light;
      c=mix(c,vec3(.098,.065,.079),f*.37+shade*.15);
      c*=.55+.45*smoothstep(0.,.38,edge);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      // The old shadow planes swept across the painted straw on each push.
      // Follow the dirt's winding edge until the loose rock leaves the track.
      float path=1.-smoothstep(.105,.18,abs(t))*(1.-boulder.w);
      vec2 offset=loc.xz-boulder.xy;
      if(path>0. && abs(offset.x)<2.5 && abs(offset.y)<1.7){
        vec4 penumbra=texture2D(shadowInk,.5+(offset-vec2(.46,.38))/vec2(4.,2.56));
        vec4 base=texture2D(shadowInk,.5+offset/vec2(2.68,1.84));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(penumbra).rgb,
                             path*penumbra.a*max(0.,.8-.62*boulder.z));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(base).rgb,
                             path*base.a*max(0.,.97-boulder.z));
      }
    }`,
  })
  const g = new T.PlaneGeometry(60, 60, 120, 150)
  g.rotateX(-Math.PI / 2)
  const ground = new T.Mesh(g, mat)
  ground.frustumCulled = false
  return ground
}
// Root each patch in the soil. Sheaves overlap in depth with the tablets
// and rock, with wind applied only toward the tips.
export function wheat(art: Painting) {
  const map = texture(art)
  const geo = new T.PlaneGeometry(1, 1, 8, 6)
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    uniforms: {
      stalks: { value: map }, time: { value: 0 }, travel: { value: 0 }, crest: { value: 0 },
      rollingStone: { value: new T.Vector2() },
    },
    vertexShader: `uniform float travel,time,crest;varying vec2 coord;varying float tint;
  uniform vec2 rollingStone;
  void main(){
    vec3 pos=(instanceMatrix*vec4(position,1.)).xyz;
    // The two ordered copies straddle the wrap. Keep one 18 m window
    // of roots, always drawing from the farthest sheaf to the nearest.
    float tile=18.*(1.+floor((travel+14.)/18.));
    float root=tile-instanceMatrix[3].z;
    float distance=root-travel;
    if(distance>14.||distance<=-4.||root>crest-.54||root<1.77){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    float s=tile-pos.z;
    // Sample light at the unbent plant, before wind or camera travel.
    float bank=smoothstep(1.8,5.6,abs(instanceMatrix[3].x));
    tint=(.32+.71*uv.y)*(.81+.22*sin(s*5.+pos.x))*(1.-.43*bank);
    pos.z=travel-s;
    // Fold the ears under the passing boulder and leave the roots in place.
    float bend=(1.-smoothstep(.48,1.35,length(pos.xz-rollingStone)))*uv.y*uv.y;
    pos.y*=1.-.91*bend;
    pos.xz+=vec2(-.43,.22)*bend;
    float x=abs(pos.x);
    pos.y+=smoothstep(1.25,4.4,x)*(.34+.097*sin(s*2.2+pos.x)+.063*cos(s*4.3+pos.x*3.));
    pos.y+=.045*max(0.,x-4.)+.024*pow(max(0.,-pos.z-4.),2.);
    pos.x+=uv.y*uv.y*.052*sin(2.*time+pos.x+s*2.);
    coord=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
  }`,
    fragmentShader: `varying vec2 coord;varying float tint;uniform sampler2D stalks;
  void main(){
    vec4 a=texture2D(stalks,coord);
    // Feather along individual stems above the soil intersection. Keep
    // the asymmetry attached to the illustration as the upper stalks sway.
    float stem=coord.x-.13*coord.y*coord.y;
    float tufts=.034*sin(39.*stem)+.021*sin(111.*stem)+.013*sin(247.*stem);
    float root=smoothstep(.19,.44,coord.y+tufts);
    float side=smoothstep(.02,.14,min(coord.x,1.-coord.x)+.28*tufts);
    float opacity=root*side*smoothstep(.35,.76,a.a);
    if(opacity<.004)discard;
    gl_FragColor=vec4(a.rgb*tint*vec3(1.,.88,.8),opacity);
    #include <colorspace_fragment>
  }`,
  })
  // Keep the original tall stalks and tuck shorter ones into the bare
  // intervals by the path. Stagger the roots so they never form a row.
  const tall = 355, infill = 158, count = tall + infill
  const patches = new T.InstancedMesh(geo, mat, count * 2)
  const row: T.Matrix4[] = []
  const m = new T.Object3D()
  let seed = 3183
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) {
    const low = i >= tall
    const d = i % 2 ? 1 : -1,
      size = low ? 0.61 + 0.59 * rnd() : 0.69 + 0.71 * rnd(),
      h = (low ? 0.31 + 0.26 * rnd() : 0.42 + 0.37 * rnd()) * size
    const x = low ? 1.74 + rnd() * 1.42 : 1.85 + rnd() ** 1.48 * 4.38
    const z = low ? (i - tall + rnd()) / infill : rnd()
    m.position.set(x * d, h * 0.37, z * 18)
    m.scale.set(size * (rnd() < 0.5 ? -1 : 1), h, 1)
    m.rotation.set(0, (rnd() - 0.5) * 1.2, 0)
    m.updateMatrix()
    row.push(m.matrix.clone())
  }
  row.sort((a, b) => a.elements[14] - b.elements[14])
  row.forEach((matrix, i) => {
    patches.setMatrixAt(i, matrix)
    matrix.elements[14] += 18
    patches.setMatrixAt(i + count, matrix)
  })
  patches.renderOrder = 1
  patches.frustumCulled = false
  return patches
}

export function positionHill(
  land: ReturnType<typeof hill>, field: ReturnType<typeof wheat>,
  travel: number, length: number, time: number, reveal: number,
) {
  const crest = length + 5.4
  // Carry the ground mesh with the roots. Two metres is exactly five
  // rows of triangles, so wrapping never changes the bed under a stalk.
  land.position.z = travel % 2
  land.material.uniforms.travel.value = travel
  land.material.uniforms.crest.value = crest
  land.material.uniforms.climbLength.value = length
  land.material.uniforms.reveal.value = reveal
  field.material.uniforms.time.value = time
  field.material.uniforms.travel.value = travel
  field.material.uniforms.crest.value = crest
  return crest
}

// Outcrops occupy persistent points along the route. The downhill camera
// passes the same landmarks again in reverse.
export function outcrops(art: Painting) {
  const geo = new T.DodecahedronGeometry(1, 0)
  const material = new T.MeshLambertMaterial({ map: texture(art), color: 0x847e86, flatShading: true })
  const stones = new T.InstancedMesh(geo, material, 136 + 2 * chips.length)
  const each = new T.Object3D()
  const list: { x: number; s: number; size: number; angle: number; ratio: number }[] = []
  let seed = 731
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let k = 0; k < 34; k++) {
    const dir = rnd() < 0.5 ? 1 : -1,
      x = dir * (1.96 + rnd() * 1.01),
      u = 4.5 + 4.91 * k + rnd() * 2.95
    const size = 0.21 + Math.pow(rnd(), 2) * 0.64
    for (let i = 0; i < 4; i++) {
      list.push({
        x: x + (rnd() - 0.38) * dir,
        s: u + rnd() * 1.86,
        size: i ? size * (0.28 + 0.45 * rnd()) : size,
        angle: rnd() * 3,
        ratio: 0.55 + rnd() * 0.74,
      })
    }
  }
  stones.frustumCulled = false
  return {
    stones,
    update(travel: number, crest: number, feet: T.Vector4[]) {
      let count = 0
      for (const stone of list) {
        const z = travel - stone.s
        if (z > 5 || z < -18 || stone.s > crest - stone.size) continue
        const { x, angle, size, ratio } = stone
        const bank = smoothStepBank(x)
        each.position.set(x, bank + 0.024 * Math.max(0, -z - 4) ** 2, z)
        each.scale.set(size, size * ratio, size * 0.92)
        each.rotation.set(0.23, angle, 0.45 * angle)
        each.updateMatrix()
        stones.setMatrixAt(count++, each.matrix)
      }
      if (travel < 4.4) for (const foot of feet) {
        const d = Math.sign(foot.x)
        for (const [u, forward, r] of chips) {
          const dx = d * u * foot.z
          const x = foot.x + dx, s = foot.y - forward * foot.z - foot.w * dx
          const bank = smoothStepBank(x) *
            (1 + (0.097 * Math.sin(s * 2.2 + x) + 0.063 * Math.cos(s * 4.3 + x * 3)) / 0.34)
          const size = r * foot.z
          const dirt = Math.max(0, soilHeight(d * u, forward, d) - 0.012)
          each.position.set(x, bank + dirt * foot.z - size * 0.025, travel - s)
          each.scale.set(size * 1.16, size * 0.48, size * 0.8)
          each.rotation.set(0.11, u * 29 + d, Math.sin(u * 56 + d) * 0.16)
          each.updateMatrix()
          stones.setMatrixAt(count++, each.matrix)
        }
      }
      stones.count = count
      stones.instanceMatrix.needsUpdate = true
    },
  }
}
function smoothStepBank(x: number) {
  const u = clamp((Math.abs(x) - 1.25) / 3.15)
  return 0.34 * u * u * (3 - 2 * u)
}
