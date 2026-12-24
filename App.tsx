import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { startHabitat } from './habitat'

const observations = [
  { id: 'web', name: 'Orb-weaver', type: 'Silk & structure', fact: 'The spiral threads of an orb web catch prey; the radial threads give the spider a less sticky route to the center.', x: 692, y: 118 },
  { id: 'hill', name: 'The anthill', type: 'Life below ground', fact: 'The mound is only the visible part of the nest. Under it, tunnels connect chambers where workers tend the colony’s young.', x: 626, y: 286 },
  { id: 'ant', name: 'Worker ant', type: 'A trail in the soil', fact: 'A worker can leave a chemical trail on the soil, guiding nestmates to a food source they cannot see.', x: 471, y: 387 },
  { id: 'beetle', name: 'Ground beetle', type: 'Among the moss', fact: 'Its hard wing cases protect delicate hindwings and help shelter its body as it pushes through the leaf litter.', x: 704, y: 425 },
] as const

function Icon({ kind, size = 19 }: { kind: 'sprig' | 'pause' | 'play' | 'focus' | 'close'; size?: number }) {
  const paths = {
    sprig: <><path d="M5 21C10 17 13 12 17 3M10 16C6 16 4 12 5 9c4 0 6 2 5 7ZM13 12c0-4 3-6 7-6-1 4-3 6-7 6Z"/><path d="M15 7c-2-2-1-5 2-6 1 2 0 4-2 6Z"/></>,
    pause: <path d="M9 5v14m6-14v14"/>,
    play: <path d="m9 5 10 7-10 7Z"/>,
    focus: <><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><circle cx="12" cy="12" r="2.5"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[kind]}</svg>
}

function pathForBlade(height: number, lean: number, width: number) {
  return `M0 0 Q${lean * .17} ${-height * .62} ${lean} ${-height} Q${lean * .45 + width} ${-height * .61} ${width} 0Z`
}

function FineVegetation({ svgRef }: { svgRef: RefObject<SVGSVGElement | null> }) {
  const tufts = [[79, 430], [122, 350], [197, 400], [269, 384], [309, 369], [753, 362], [794, 334], [830, 353], [866, 406], [888, 383]]
  return <svg ref={svgRef} className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 900 600" aria-hidden="true">
    <defs>
      <linearGradient id="leaf-light" x1="0" x2="1" y1="1" y2="0" gradientUnits="objectBoundingBox">
        <stop stopColor="#232812"/><stop offset=".52" stopColor="#535b2d"/><stop offset=".85" stopColor="#797c45"/><stop offset="1" stopColor="#aea874"/>
      </linearGradient>
      <radialGradient id="dew" cx=".28" cy=".24" r=".8">
        <stop stopColor="#fff9d9" stopOpacity=".87"/><stop offset=".22" stopColor="#bab993" stopOpacity=".25"/><stop offset=".72" stopColor="#1b2117" stopOpacity=".48"/><stop offset="1" stopColor="#c7c29a" stopOpacity=".73"/>
      </radialGradient>
    </defs>
    {tufts.flatMap(([x, y], cluster) => Array.from({ length: 12 }, (_, i) => {
      const seed = (i + 1) * (cluster + 13)
      const height = 9 + (seed * 13 % 51)
      const lean = (seed * 17 % 55) - 29
      const width = .5 + (seed * 7 % 22) / 10
      const bx = x + (seed * 11 % 34) - 17
      const by = y + (seed * 19 % 17) - 8
      return <g key={`${cluster}-${i}`} transform={`translate(${bx} ${by})`} opacity={.18 + (seed % 6) * .065}>
        <g data-blade={`${bx},${by - height / 2},${seed}`} className="origin-[0px_0px] will-change-transform">
          <path d={pathForBlade(height, lean, width)} fill="url(#leaf-light)"/>
          {seed % 7 === 0 && <ellipse cx={lean * .91} cy={-height * .94} rx={1.1} ry={1.5} fill="url(#dew)"/>}
        </g>
      </g>
    }))}
    <g data-silk="" className="origin-[690px_120px]" fill="none" stroke="#dbd9bd" strokeOpacity=".3" strokeWidth=".43">
      <path d="M633 87 691 119 745 79M650 155 691 119 755 137M684 159 691 119 700 80M663 103 691 119 717 148"/>
      <path d="m685 115 8-6 9 3 2 10-7 5-8 2-5-5Zm-9-5 17-11 17 6 7 20-13 9-17 6-12-7Zm-11-6 30-14 24 7 20 36-25 11-29 8-22-11Z"/>
    </g>
  </svg>
}

export default function App() {
  const viewport = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const photograph = useRef<HTMLImageElement>(null)
  const warp = useRef<HTMLCanvasElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const plants = useRef<SVGSVGElement>(null)
  const markerRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const closeRef = useRef<HTMLButtonElement>(null)
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [markers, setMarkers] = useState(true)
  const [selected, setSelected] = useState<(typeof observations)[number] | null>(null)
  const [missing, setMissing] = useState(false)
  const pausedRef = useRef(paused)
  const pointer = useRef({ x: -1000, y: -1000 })

  useEffect(() => { pausedRef.current = paused }, [paused])
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = (event: MediaQueryListEvent) => { if (event.matches) setPaused(true) }
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])

  useEffect(() => {
    const root = viewport.current, scene = stage.current
    if (!root || !scene || !canvas.current || !warp.current || !plants.current || !photograph.current) return
    let scale = 1, x = 0, y = 0
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = root
      scale = Math.max(w / 900, h / 600)
      const portrait = w / h < 1.12
      x = (w - 900 * scale) * (portrait ? .71 : .51)
      y = (h - 600 * scale) * .53
      scene.style.transform = `translate(${x}px,${y}px) scale(${scale})`
      root.style.setProperty('--habitat-frame', scene.style.transform)
      root.style.setProperty('--touch-size', `${Math.max(44, 44 / scale)}px`)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(root)
    const move = (event: PointerEvent) => {
      const bounds = root.getBoundingClientRect()
      pointer.current = { x: (event.clientX - bounds.left - x) / scale, y: (event.clientY - bounds.top - y) / scale }
    }
    const leave = () => { pointer.current = { x: -1000, y: -1000 } }
    const release = (event: PointerEvent) => { if (event.pointerType !== 'mouse') leave() }
    root.addEventListener('pointermove', move)
    root.addEventListener('pointerdown', move)
    root.addEventListener('pointerup', release)
    root.addEventListener('pointerleave', leave)
    root.addEventListener('pointercancel', leave)
    const stop = startHabitat(canvas.current, warp.current, photograph.current, plants.current, pointer, pausedRef, markerRefs)
    return () => {
      stop()
      observer.disconnect()
      root.removeEventListener('pointermove', move)
      root.removeEventListener('pointerdown', move)
      root.removeEventListener('pointerup', release)
      root.removeEventListener('pointerleave', leave)
      root.removeEventListener('pointercancel', leave)
    }
  }, [])

  const dismiss = () => {
    if (selected) markerRefs.current[selected.id]?.focus()
    setSelected(null)
  }
  useEffect(() => { if (selected) closeRef.current?.focus({ preventScroll: true }) }, [selected])

  return (
    <main ref={viewport} onKeyDown={(event) => { if (event.key === 'Escape' && selected) dismiss() }} aria-label="A living patch of earth, an interactive grassland"
      className="relative isolate h-svh min-h-[260px] w-full overflow-hidden bg-[#171b10] text-[#f3eddb] selection:bg-[#dbd5ba] selection:text-[#161911]">
      <div ref={stage} className="absolute left-0 top-0 h-[600px] w-[900px] origin-top-left">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_45%_6%,#686045_0%,#30351a_37%,#222516_58%,#181510_80%)]"/>
        <img ref={photograph} className="absolute inset-0 size-full object-cover" width="900" height="600" src={`${import.meta.env.BASE_URL}grassland.webp`} alt="" onError={() => setMissing(true)} />
        <canvas ref={warp} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true"/>
        <FineVegetation svgRef={plants}/>
        <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true"/>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(9,13,8,.66),transparent_25%,transparent_68%,rgba(9,12,7,.87)),linear-gradient(90deg,rgba(8,12,7,.25),transparent_34%,transparent_76%,rgba(8,12,7,.18))]" aria-hidden="true"/>
      <header className="pointer-events-none absolute inset-x-5 top-6 z-10 flex items-start justify-between gap-5 sm:inset-x-9 sm:top-8 lg:inset-x-12 lg:top-10">
        <div className="flex items-center gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-[#f0ebd6]/35 bg-[#12160e]/35"><Icon kind="sprig" size={22}/></span>
          <div>
            <p className="mb-1 font-mono text-[12px] leading-tight tracking-[.15em] text-[#e2dbc5]">FIELD STUDY / 01</p>
            <h1 className="font-editorial text-[16px] leading-tight tracking-[.075em] sm:text-[20px]">A SMALL WORLD, ALIVE.</h1>
          </div>
        </div>
        <div className="hidden items-center gap-2.5 rounded-full border border-[#f0ebd6]/25 bg-[#13170e]/65 px-3.5 py-2 font-mono text-[12px] tracking-[.12em] sm:flex">
          <span className={`size-1.5 rounded-full ${paused ? 'bg-[#b8ad93]' : 'bg-[#bfcf9d]'}`}/>{paused ? 'MOTION PAUSED' : 'LIVING HABITAT'}
        </div>
      </header>
      {!missing && <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-0 top-0 h-[600px] w-[900px] origin-top-left [transform:var(--habitat-frame)]">
          {observations.map((note) => (
            <button key={note.id} type="button" ref={(el) => { markerRefs.current[note.id] = el }}
              hidden={!markers} aria-label={`Observe: ${note.name}`} aria-expanded={selected?.id === note.id}
              onClick={() => setSelected(note)}
              style={{ left: note.x, top: note.y, '--shift-x': '0px', '--shift-y': '0px' } as CSSProperties}
              className="group pointer-events-auto absolute z-10 grid size-[max(44px,var(--touch-size,44px))] translate-x-[calc(-50%+var(--shift-x))] translate-y-[calc(-50%+var(--shift-y))] place-items-center rounded-full text-[#fbf3da] focus-visible:bg-[#171b12]/70 aria-expanded:bg-[#171b12]/55">
              <span className="grid size-[19px] place-items-center rounded-full border border-[#f7eed6]/80 bg-[#14190f]/55 shadow-[0_0_0_3px_rgba(15,19,12,.22)] transition-colors group-hover:bg-[#62684b] group-focus-visible:bg-[#62684b] group-aria-expanded:bg-[#62684b]"><span className="size-[4px] rounded-full bg-current"/></span>
              <span aria-hidden="true" className="pointer-events-none absolute top-[34px] hidden whitespace-nowrap rounded-sm bg-[#15190f] px-2 py-1 text-[14px] leading-tight group-hover:sm:block group-focus-visible:sm:block">{note.name}</span>
            </button>
          ))}
        </div>
      </div>}
      {missing && <p role="status" className="absolute inset-x-5 top-1/2 mx-auto w-fit rounded-sm bg-[#161a11] px-4 py-3 text-center text-sm">The grassland photograph could not be loaded.</p>}
      {selected && <aside aria-label={`Field note: ${selected.name}`} className="absolute bottom-[92px] left-5 z-20 w-[min(342px,calc(100%-2.5rem))] border border-[#e6ddc0]/30 bg-[#171b10]/95 p-5 shadow-xl sm:bottom-27 sm:left-9 lg:left-12">
        <p className="pr-9 font-mono text-xs tracking-[.14em] text-[#d6d0b5]">{selected.type.toUpperCase()}</p>
        <h2 className="mt-2 pr-9 font-editorial text-3xl">{selected.name}</h2>
        <p className="mt-2.5 text-sm leading-relaxed text-[#e5dfcb]">{selected.fact}</p>
        <button ref={closeRef} type="button" aria-label="Close field note" onClick={dismiss} className="absolute right-2 top-2 grid size-11 place-items-center rounded-full hover:bg-[#f4edd7]/15"><Icon kind="close"/></button>
      </aside>}
      <footer className="absolute inset-x-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-10 flex items-end justify-between gap-3 border-t border-[#e9e0c5]/30 pt-3 sm:inset-x-9 sm:bottom-7 sm:pt-4 lg:inset-x-12 lg:bottom-8">
        <div className="pointer-events-none flex min-h-11 flex-col justify-center gap-1">
          <p className="font-mono text-[12px] leading-tight tracking-[.13em] text-[#e5dcc2]">01 <span className="mx-1 text-[#b9c49e]">/</span> THE GRASSLAND</p>
          <p className="font-editorial text-[15px] leading-tight text-[#f1ead5] sm:text-[17px]">{markers ? 'Look closer. Life is everywhere.' : 'An uninterrupted view.'}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" title={markers ? 'Hide observation markers' : 'Show observation markers'} aria-label="Observation markers" aria-pressed={markers}
            onClick={() => { setMarkers(!markers); setSelected(null) }}
            className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-[#ede5cb]/35 bg-[#13170e]/80 px-2.5 hover:bg-[#383d29] sm:px-3.5">
            <Icon kind="focus" size={17}/><span className="hidden text-sm sm:inline">Field notes</span>
          </button>
          <button type="button" aria-label={paused ? 'Resume habitat motion' : 'Pause habitat motion'} title={paused ? 'Resume motion' : 'Pause motion'} onClick={() => setPaused(!paused)} className="grid size-11 place-items-center rounded-full border border-[#ede5cb]/35 bg-[#13170e]/80 hover:bg-[#383d29]">
            <Icon kind={paused ? 'play' : 'pause'} size={18}/>
          </button>
        </div>
      </footer>
    </main>
  )
}
