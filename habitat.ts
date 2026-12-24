type Point = { x: number; y: number }
type Current<T> = { current: T }
const W = 900, H = 600
const between = (min: number, max: number) => min + Math.random() * (max - min)
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
const point = (x: number, y: number): Point => ({ x, y })
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const lerp = (a: number, b: number, fraction: number) => a + (b - a) * fraction

// The displacements are localized to photographed stems, leaving the earth in place.
function photographMotion(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  canvas.style.visibility = 'hidden'
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return () => {}
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null
  }
  const vertex = compile(gl.VERTEX_SHADER, `
    attribute vec2 position;
    varying vec2 uv;
    void main(){ uv=vec2((position.x+1.)*.5,(1.-position.y)*.5); gl_Position=vec4(position,0.,1.); }
  `)
  const fragment = compile(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D photo;
    uniform float time;
    uniform float breeze;
    uniform vec2 cursor;
    varying vec2 uv;
    void main(){
      vec2 p=uv;
      float farField=(1.-smoothstep(.29,.56,p.y))*.45;
      float leftGrass=(1.-smoothstep(.26,.46,p.x))*(1.-smoothstep(.51,.71,p.y));
      float rightGrass=smoothstep(.76,.92,p.x)*(1.-smoothstep(.39,.62,p.y));
      float anchored=smoothstep(.001,.045,p.x)*smoothstep(.001,.045,1.-p.x)*smoothstep(.0,.03,p.y);
      float vegetation=max(max(leftGrass,rightGrass),farField)*anchored;
      float waves=sin(p.x*31.+p.y*10.-time*1.31)*.38+sin(p.x*67.-p.y*21.-time*.83)*.22;
      vec2 away=p-cursor;
      float nearPointer=1.-smoothstep(.01,.14,length(away*vec2(1.5,1.)));
      float sway=(breeze*.53+waves)*vegetation;
      vec2 ripple=vec2(sway*.0055, (waves*.35+breeze*.14)*vegetation*.0045);
      vec2 touch=clamp(away*nearPointer*.27,vec2(-.01),vec2(.01))*vegetation;
      vec3 rgb=texture2D(photo,clamp(p-ripple-touch,0.,1.)).rgb;
      float light=1.+(.013*sin(time*.22)+.009*breeze)*exp(-5.*distance(p,vec2(.39,.11)));
      gl_FragColor=vec4(rgb*light,1.);
    }
  `)
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  const texture = gl.createTexture()
  if (!vertex || !fragment || !program || !buffer || !texture) return () => {}
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return () => {}
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'position')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const time = gl.getUniformLocation(program, 'time')
  const breeze = gl.getUniformLocation(program, 'breeze')
  const cursor = gl.getUniformLocation(program, 'cursor')
  let loaded = false
  canvas.addEventListener('webglcontextlost', () => { canvas.style.visibility = 'hidden' }, { once: true })
  return (t: number, wind: number, pointer: Point) => {
    if (!loaded) {
      if (!image.complete || !image.naturalWidth) return
      const width = window.matchMedia('(pointer: coarse)').matches ? 900 : 1440
      canvas.width = width
      canvas.height = width * H / W
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      if (gl.getError() !== gl.NO_ERROR) return
      canvas.style.visibility = 'visible'
      loaded = true
    }
    if (gl.isContextLost()) return
    gl.uniform1f(time, t)
    gl.uniform1f(breeze, wind)
    gl.uniform2f(cursor, pointer.x / W, pointer.y / H)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

type Walker = Point & {
  route: Point[]; node: number; angle: number; gait: number; speed: number; rest: number;
  scale: number; out: boolean; carrying: boolean; hole: number; backtrack: boolean;
}
const holes = [point(650, 266), point(683, 344)]
const trails = [
  [point(650, 266), point(627, 282), point(604, 310), point(568, 326), point(532, 347), point(510, 371), point(457, 390), point(425, 433), point(401, 473)],
  [point(683, 344), point(667, 363), point(630, 376), point(594, 401), point(550, 392), point(511, 410), point(482, 458), point(446, 486)],
  [point(683, 344), point(709, 351), point(726, 368), point(751, 385), point(742, 416), point(777, 449), point(808, 468)],
]
function antRoute(id: number, out: boolean) {
  const route = trails[id].map((p, i) => i === 0 ? p : point(p.x + between(-12, 12), p.y + between(-8, 8)))
  return out ? route : route.reverse()
}
function makeAnt(i: number): Walker {
  const id = i % trails.length
  const out = i % 2 === 0
  const route = antRoute(id, out)
  const node = i === 0 ? 7 : 1 + (i * 3) % (route.length - 1)
  return { ...route[node - 1], route, node, angle: 0, gait: between(0, 5), speed: between(11, 21), scale: between(.62, .96), out, rest: between(0, .6), carrying: !out && Math.random() < .45, hole: id, backtrack: false }
}

function walk(a: Walker, dt: number, pointer: Point) {
  if (a.rest > 0) { a.rest -= dt; return }
  const target = a.route[a.node]
  const d = dist(a, target)
  if (d < 1.5) {
    if (a.node + 1 < a.route.length) {
      a.node++
      if (Math.random() < .26) a.rest = between(.15, .95)
    } else {
      const start = a.route[0]
      a.route.reverse()
      // Off-trail wander stops share the same gait logic without teleporting.
      if (!a.backtrack) {
        a.out = !a.out
        a.route = antRoute(a.hole, a.out)
        a.carrying = !a.out && Math.random() < .45
      } else {
        a.route = [target, point(clamp(start.x + between(-29, 29), 658, 711), clamp(start.y + between(-24, 24), 384, 454))]
      }
      a.node = 1
      a.rest = a.backtrack || !a.out ? between(.4, 2) : between(2, 7)
    }
    return
  }
  const close = dist(a, pointer)
  if (close < 17 && close > 1 && Math.random() < dt * 1.8) {
    a.rest = between(.2, 1)
    a.angle += between(-.7, .7)
    return
  }
  const dir = Math.atan2(target.y - a.y, target.x - a.x)
  a.angle += Math.atan2(Math.sin(dir - a.angle), Math.cos(dir - a.angle)) * Math.min(1, dt * 9)
  const speed = dt * a.speed
  a.x += Math.cos(dir) * Math.min(d, speed)
  a.y += Math.sin(dir) * Math.min(d, speed)
  a.gait += speed * 1.2
}

function insect(ctx: CanvasRenderingContext2D, a: Walker, kind: 'ant' | 'beetle' | 'spider', time: number) {
  const beetle = kind === 'beetle', spider = kind === 'spider'
  const fade = kind === 'ant' ? clamp(Math.min(...holes.map((h) => dist(h, a))) / 10, 0, 1) : 1
  ctx.save()
  ctx.translate(a.x, a.y)
  ctx.rotate(a.angle)
  ctx.scale(a.scale, a.scale)
  ctx.globalAlpha = fade * .94
  ctx.fillStyle = '#110f0ab0'
  ctx.beginPath(); ctx.ellipse(-.7, 1.6, beetle ? 7.4 : 5.8, 2.9, 0, 0, 7); ctx.fill()

  ctx.lineWidth = beetle ? .65 : .5
  ctx.lineCap = 'round'
  for (const s of [-1, 1]) for (let i = 0; i < (spider ? 4 : 3); i++) {
    const phase = Math.sin(a.gait + i * Math.PI + s * 1.57)
    const base = 1.2 - i * .85
    const knee = base + (1 - i) * 1.6 + phase
    ctx.strokeStyle = beetle ? '#3b2c19' : '#221d13'
    ctx.beginPath()
    ctx.moveTo(base, s * .6)
    ctx.lineTo(knee, s * (2.4 + i * .33))
    ctx.lineTo(knee + (1 - i) * 1.1 + phase * .62, s * (4.3 + (spider ? 1.2 : 0) + phase * .5))
    ctx.stroke()
  }
  const body = (x: number, rx: number, ry: number, highlight: string) => {
    const shade = ctx.createLinearGradient(x - rx * .15, -ry, x + rx * .45, ry)
    shade.addColorStop(0, highlight)
    shade.addColorStop(.35, beetle ? '#423826' : '#33271c')
    shade.addColorStop(.78, '#15110c')
    shade.addColorStop(1, '#0c0b09')
    ctx.fillStyle = shade
    ctx.beginPath(); ctx.ellipse(x, 0, rx, ry, 0, 0, 7); ctx.fill()
  }
  body(beetle ? -2.1 : -2.8, beetle ? 5 : spider ? 2.4 : 2.65, beetle ? 3.2 : 1.55, beetle ? '#9b865b' : '#776048')
  body(0, beetle ? 2.5 : 1.13, beetle ? 2.6 : .86, '#79624b')
  if (!spider) {
    body(beetle ? 3.05 : 2.22, beetle ? 1.75 : 1.36, beetle ? 1.65 : 1.16, '#7c6248')
    ctx.strokeStyle = '#302418'
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(3, s * .55)
      ctx.lineTo(4.6, s * (1.1 + Math.sin(time * 6 + s) * .35))
      ctx.lineTo(5.3, s * 2.6); ctx.stroke()
    }
  }
  if (beetle) {
    ctx.strokeStyle = '#20170f'; ctx.lineWidth = .45
    ctx.beginPath(); ctx.moveTo(-6.7, .05); ctx.quadraticCurveTo(-3.5, -.3, -.25, .07); ctx.stroke()
  }
  if (a.carrying) {
    ctx.fillStyle = '#a89b66'
    ctx.beginPath(); ctx.moveTo(4.3, -1.2); ctx.lineTo(6.6, -1.4); ctx.lineTo(6.1, .9); ctx.lineTo(4.2, .45); ctx.fill()
  }
  ctx.restore()
}

const leafShape = new Path2D('M-6 0 Q-3 -3 1 -2.5 Q5 -2 7 -.6 Q4 2.2 0 2.7 Q-4 2.4 -6 0Z')
type Leaf = Point & { angle: number; phase: number; ground: number; size: number }

export function startHabitat(
  canvas: HTMLCanvasElement, warp: HTMLCanvasElement, photo: HTMLImageElement, svg: SVGSVGElement,
  pointer: Current<Point>, paused: Current<boolean>, markers: Current<Record<string, HTMLButtonElement | null>>,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  const small = window.matchMedia('(pointer: coarse)').matches
  const resolution = small ? 1.2 : 1.6
  canvas.width = W * resolution
  canvas.height = H * resolution
  ctx.scale(resolution, resolution)
  const renderPhoto = photographMotion(warp, photo)
  const blades = Array.from(svg.querySelectorAll<SVGGElement>('[data-blade]')).map((el) => ({ el, params: el.dataset.blade!.split(',').map(Number) }))
  const silk = svg.querySelector<SVGGElement>('[data-silk]')
  const ants = Array.from({ length: small ? 7 : 13 }, (_, i) => makeAnt(i))
  const beetle: Walker = { ...makeAnt(0), x: 704, y: 425, route: [point(704, 425), point(690, 445), point(674, 427), point(688, 417)], node: 1, scale: .85, speed: 8, backtrack: true, carrying: false }
  const spider: Walker = { ...beetle, x: 692, y: 118, scale: .69 }
  let silkLength = 0, silkEvent = between(7, 15)
  let wind = 0, goal = .12, gustEnd = 0, time = 0
  let leafEvent = between(9, 19), leaf: Leaf | null = null
  let flightEvent = between(12, 24), flight: { start: number; duration: number; from: Point; to: Point; wing: number } | null = null
  let dewEvent = between(6, 14), dew = 0
  const settled: Leaf[] = []
  let frame = 0, last = 0, wasPaused = false, painted = false, stopped = false
  const smoothPointer = point(-1000, -1000)
  const shiftMarker = (id: string, p: Point, x: number, y: number) => {
    const marker = markers.current[id]
    if (!marker) return
    marker.style.setProperty('--shift-x', `${p.x - x}px`)
    marker.style.setProperty('--shift-y', `${p.y - y}px`)
  }
  const drawLeaf = (l: Leaf) => {
    ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.angle); ctx.scale(l.size, l.size * (.75 + .24 * Math.cos(l.phase)))
    ctx.fillStyle = '#645233'; ctx.fill(leafShape)
    ctx.strokeStyle = '#a0865b'; ctx.lineWidth = .36
    ctx.beginPath(); ctx.moveTo(-6, .1); ctx.quadraticCurveTo(-1, .9, 6, -.55); ctx.stroke()
    ctx.restore()
  }
  const tick = (now: number) => {
    if (stopped) return
    frame = requestAnimationFrame(tick)
    if (now - last < (small ? 31 : 25)) return
    const dt = paused.current ? 0 : clamp((now - (last || now)) / 1000, 0, .065)
    last = now
    if (paused.current && wasPaused && painted) return
    wasPaused = paused.current
    painted = true
    time += dt
    if (time >= gustEnd) {
      goal = between(-.25, 1) * (Math.random() > .62 ? 1 : .28)
      gustEnd = time + between(1.7, 7.2)
    }
    wind = lerp(wind, goal, dt * .7)
    const breezy = wind + Math.sin(time * .63) * .12
    if (pointer.current.x < -500) {
      smoothPointer.x = lerp(smoothPointer.x, -1000, dt * 2)
      smoothPointer.y = lerp(smoothPointer.y, -1000, dt * 2)
    } else if (smoothPointer.x < -500) {
      Object.assign(smoothPointer, pointer.current)
    } else {
      smoothPointer.x = lerp(smoothPointer.x, pointer.current.x, dt * 8)
      smoothPointer.y = lerp(smoothPointer.y, pointer.current.y, dt * 8)
    }
    if (!paused.current) renderPhoto(time, breezy, smoothPointer)
    if (small ? Math.floor(now / 33) % 2 === 0 : true) {
      for (const { el, params: [x, y, seed] } of blades) {
        const near = clamp(1 - dist({ x, y }, smoothPointer) / 82, 0, 1)
        const sway = (Math.sin(time * (.54 + seed % 9 * .18) - x / 86 + seed) * 1.6 + breezy * 4 + Math.sin(time - x / 98)) * (.26 + seed % 10 * .09)
        const bend = clamp((x - smoothPointer.x) / 16, -1, 1) * near * 8
        el.style.transform = `rotate(${sway + bend}deg)`
      }
      if (silk) silk.style.transform = `rotate(${breezy * 1.35 + Math.sin(time * 1.1) * .37}deg)`
    }
    ctx.clearRect(0, 0, W, H)
    for (let i = 0; i < ants.length; i++) {
      const ant = ants[i]
      if (dt && ant.rest <= 0 && dist(ant, ants[(i + 1) % ants.length]) < 6 && Math.random() < dt * 1.2) ant.rest = between(.25, .8)
      walk(ant, dt, smoothPointer)
      insect(ctx, ant, 'ant', time)
    }
    walk(beetle, dt, smoothPointer)
    insect(ctx, beetle, 'beetle', time)
    // The worker reticle stays near the trail, not inside a nest entrance.
    const trailFocus = point(503, 389)
    const trailAnt = ants.reduce((near, ant) => dist(ant, trailFocus) < dist(near, trailFocus) ? ant : near)
    shiftMarker('ant', trailAnt, 471, 387)
    shiftMarker('beetle', beetle, 704, 425)
    if (time > silkEvent) {
      const elapsed = time - silkEvent
      silkLength = elapsed < 3.6 ? elapsed * 12 : Math.max(0, 43 - (elapsed - 5.5) * 18)
      silkLength = clamp(silkLength, 0, 43)
      if (elapsed > 8) { silkEvent = time + between(9, 24); silkLength = 0 }
    }
    spider.x = 692 + Math.sin(time * 2.2) * 1.3 + breezeOffset()
    spider.y = 118 + silkLength + Math.sin(time * .46) * 4
    spider.angle = silkLength > 0 ? 1.5 : -.5 + Math.sin(time * .55) * .65
    spider.gait += dt * (silkLength > 0 ? 6 : 1.7)
    if (silkLength > 0) {
      ctx.strokeStyle = '#e7e4c27a'; ctx.lineWidth = .43
      ctx.beginPath(); ctx.moveTo(692, 118); ctx.quadraticCurveTo(spider.x - 2, 118 + silkLength * .53, spider.x, spider.y); ctx.stroke()
    }
    insect(ctx, spider, 'spider', time)
    function breezeOffset() { return breezy * (1 + silkLength * .12) }
    shiftMarker('web', spider, 692, 118)

    if (time > leafEvent && !leaf) leaf = { x: between(537, 804), y: between(126, 225), angle: between(0, 7), phase: 0, ground: between(380, 535), size: between(.45, .85) }
    if (leaf) {
      leaf.phase += dt * 3.6
      leaf.x += (Math.sin(leaf.phase * .74) * 20 + breezy * 19) * dt
      leaf.y += (26 + Math.sin(leaf.phase) * 9) * dt
      leaf.angle += (Math.sin(leaf.phase * .8) * 1.6 + .75 + breezy) * dt
      if (leaf.y >= leaf.ground) {
        leaf.angle *= .16; settled.push(leaf)
        if (settled.length > 5) settled.shift()
        leaf = null; leafEvent = time + between(12, 29)
      } else drawLeaf(leaf)
    }
    settled.forEach(drawLeaf)
    if (time > dewEvent) {
      dew = (time - dewEvent) / 2.9
      const x = 220 + dew * 92, y = 189 + dew * 18 + dew * dew * 38
      const droplet = ctx.createRadialGradient(x - .63, y - 1, .15, x, y, 2.4)
      droplet.addColorStop(0, '#fff9d9'); droplet.addColorStop(.37, '#d0d2a950'); droplet.addColorStop(.74, '#212d1b95'); droplet.addColorStop(1, '#cbc8a371')
      ctx.fillStyle = droplet
      ctx.beginPath(); ctx.ellipse(x, y, 1.65, 2.4, -.42, 0, 7); ctx.fill()
      if (dew >= 1) { dew = 0; dewEvent = time + between(13, 29) }
    }
    if (time > flightEvent && !flight) {
      flight = { start: time, duration: between(5, 8), from: point(between(463, 660), between(84, 211)), to: point(between(763, 847), between(159, 216)), wing: between(0, 5) }
    }
    if (flight) {
      const u = clamp((time - flight.start) / flight.duration, 0, 1)
      const ease = u * (2 - u)
      const wobble = Math.sin(u * Math.PI) * (1 - u)
      const x = lerp(flight.from.x, flight.to.x, ease) + wobble * Math.sin(u * 26) * 24 + breezy * wobble * 12
      const y = lerp(flight.from.y, flight.to.y, ease) + wobble * (Math.sin(u * 18) * 28 - 46)
      const wing = u < .96 ? .21 + Math.abs(Math.sin(time * 23 + flight.wing)) * .79 : .19
      ctx.save(); ctx.translate(x, y); ctx.rotate(u < .95 ? -.29 + Math.sin(u * 21) * .37 : -.2)
      for (const side of [-1, 1]) {
        ctx.save(); ctx.scale(1, wing * side)
        ctx.fillStyle = '#8c724dcc'; ctx.strokeStyle = '#312a1b'; ctx.lineWidth = .36
        ctx.beginPath(); ctx.moveTo(.3, 0); ctx.bezierCurveTo(4.9, 5.4, 1.4, 8.5, -1.7, 5.4); ctx.bezierCurveTo(-6, 6.2, -5.1, 2.8, .3, 0); ctx.fill(); ctx.stroke()
        ctx.restore()
      }
      ctx.strokeStyle = '#211d14'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(-2.9, 0); ctx.lineTo(2.1, 0); ctx.stroke(); ctx.restore()
      if (time - flight.start > flight.duration + 3.4) { flight = null; flightEvent = time + between(16, 35) }
    }
  }
  frame = requestAnimationFrame(tick)
  return () => { stopped = true; cancelAnimationFrame(frame) }
}
