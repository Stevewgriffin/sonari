import { useId } from 'react'

// Without a photo, a card shows the material it could be bound in, lit from one side.
const MATERIALS = {
  cloth: { color: '#2f5644', grain: '0.9 0.32', depth: 1.5, foil: true },
  paper: { color: '#f3e9d6', grain: '0.035 0.05', depth: 1.3, foil: false },
  leather: { color: '#4a3a2e', grain: '0.13 0.15', depth: 2.4, foil: true },
  linen: { color: '#7c2f3a', grain: '0.28 0.95', depth: 1.7, foil: true },
}

const MOTIFS = {
  // A low sun over still water
  cloth: <><path d="M70 100a30 30 0 0 1 60 0" /><path d="M48 100h104M62 110h76M76 120h48M88 130h24" /></>,
  // Two rings
  paper: <><circle cx="84" cy="100" r="28" /><circle cx="116" cy="100" r="28" /></>,
  // Laurel
  leather: <path d="M96 138C66 130 58 100 70 72M104 138c30-8 38-38 26-66M66 84c-10-2-14-8-14-16 10 1 15 7 14 16ZM63 102c-11 1-17-4-20-12 11-1 18 4 20 12ZM69 120c-10 5-18 1-23-6 10-4 19-1 23 6ZM134 84c10-2 14-8 14-16-10 1-15 7-14 16ZM137 102c11 1 17-4 20-12-11-1-18 4-20 12ZM131 120c10 5 18 1 23-6-10-4-19-1-23 6Z" />,
  // One continuous line
  linen: <path d="M40 122c30 0 60-2 60-2s-40-22-40-46c0-24 32-28 40-6 8-22 40-18 40 6 0 24-40 46-40 46s30 2 60 2" />,
}

export default function SampleCover({ sample, large = false }) {
  const id = useId()
  const { cover, title, image } = sample
  if (image) return <div className="cover"><img src={image.src} alt={image.alt} loading={large ? 'eager' : 'lazy'} /></div>
  const { color, grain, depth, foil } = MATERIALS[cover]
  return (
    <div className={`cover ${foil ? 'foil' : 'ink'}`} aria-hidden="true">
      <svg className="material" width="100%" height="100%">
        <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency={grain} numOctaves="4" seed="7" />
          <feDiffuseLighting surfaceScale={depth} lightingColor={color} diffuseConstant="1.15"><feDistantLight azimuth="225" elevation="58" /></feDiffuseLighting>
        </filter>
        <rect width="100%" height="100%" filter={`url(#${id})`} />
      </svg>
      <svg className="motif" viewBox="30 50 140 100">
        <defs><linearGradient id={`${id}f`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f3dfae" /><stop offset=".45" stopColor="#b28b45" /><stop offset=".6" stopColor="#f0d9a2" /><stop offset="1" stopColor="#a67f3b" /></linearGradient></defs>
        <g stroke={`url(#${id}f)`}>{MOTIFS[cover]}</g>
      </svg>
      <span className="stamp">{title}</span>
    </div>
  )
}
