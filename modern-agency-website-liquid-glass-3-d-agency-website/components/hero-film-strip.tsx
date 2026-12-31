"use client"

import Image from "next/image"
import { Play } from "lucide-react"
import LazyVideo from "./lazy-video"

type Frame = {
  title: string
  subtitle: string
  kind: "film" | "still"
  src: string
  poster?: string
  alt: string
}

export const HERO_FRAMES: Frame[] = [
  {
    title: "The edit",
    subtitle: "RAW to gallery-ready",
    kind: "film",
    src: "/media/shoot-vertical.mp4",
    poster: "/media/shoot-vertical.jpg",
    alt: "A photographer colour-grading a portrait on a desktop monitor in Lightroom",
  },
  {
    title: "On set",
    subtitle: "Studio portraits",
    kind: "still",
    src: "/media/studio-shoot.jpg",
    alt: "A photographer framing a seated model with a camera in a bright white studio",
  },
  {
    title: "Match day",
    subtitle: "Sports & sidelines",
    kind: "still",
    src: "/media/game-day.jpg",
    alt: "A sports photographer crouching on the sideline with a telephoto lens",
  },
  {
    title: "After dark",
    subtitle: "Low-light portraits",
    kind: "still",
    src: "/media/faceless.jpg",
    alt: "Black-and-white portrait of a hooded photographer aiming a camera at the viewer",
  },
  {
    title: "On assignment",
    subtitle: "Editorial & press",
    kind: "still",
    src: "/media/on-assignment.jpg",
    alt: "A smiling photographer resting a large telephoto lens on her shoulder",
  },
]

const CARD_GAP = 12
// The set is repeated three times so the CSS loop (translate -33.333%) is seamless.
const TRACK_SETS = [0, 1, 2]
// Pixels per second the strip travels — slow enough to read each frame as it passes.
const SCROLL_SPEED = 34

export function HeroFilmStrip({ height, viewportWidth }: { height: number; viewportWidth: number }) {
  // Mirrors the wrapper's px-3 sm:px-4 so the cards span the full row edge to edge.
  const inset = viewportWidth >= 640 ? 16 : 12
  const innerWidth = Math.max(220, viewportWidth - inset * 2)
  const columns = innerWidth >= 1000 ? 5 : innerWidth >= 600 ? 3 : 2
  const cardWidth = Math.floor((innerWidth - (columns - 1) * CARD_GAP) / columns)
  const setWidth = HERO_FRAMES.length * (cardWidth + CARD_GAP)
  const durationSeconds = Math.round(setWidth / SCROLL_SPEED)

  return (
    <div className="film-strip relative w-full overflow-hidden" style={{ height }}>
      <div className="film-strip-track flex w-max" style={{ animationDuration: `${durationSeconds}s` }}>
        {TRACK_SETS.map((setIndex) => (
          <div
            key={setIndex}
            className="flex shrink-0"
            style={{ gap: CARD_GAP, paddingRight: CARD_GAP }}
            aria-hidden={setIndex > 0 ? "true" : undefined}
          >
            {HERO_FRAMES.map((frame, frameIndex) => (
              <FilmCard
                key={frameIndex}
                frame={frame}
                width={cardWidth}
                height={height}
                live={setIndex === 0 && frameIndex === 0}
                clickable={setIndex === 0}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function FilmCard({
  frame,
  width,
  height,
  live,
  clickable,
}: {
  frame: Frame
  width: number
  height: number
  live: boolean
  clickable: boolean
}) {
  const isFilm = frame.kind === "film"

  const content = (
    <>
      <div className="relative h-full w-full overflow-hidden rounded-[20px] bg-neutral-900">
        {isFilm && live ? (
          <LazyVideo
            src={frame.src}
            poster={frame.poster}
            className="absolute inset-0 h-full w-full object-cover"
            autoplay
            loop
            muted
            playsInline
            aria-label={frame.alt}
          />
        ) : (
          <Image
            src={isFilm && frame.poster ? frame.poster : frame.src}
            alt={frame.alt}
            fill
            sizes={`${width}px`}
            className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
          />
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />

        {isFilm && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-[#B8F53D] backdrop-blur">
            <Play className="size-2.5 fill-current" aria-hidden="true" />
            Film
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="text-base font-semibold leading-tight text-white sm:text-lg">{frame.title}</p>
          <p className="mt-0.5 text-xs text-white/65">{frame.subtitle}</p>
        </div>
      </div>
    </>
  )

  if (!clickable) {
    return (
      <div
        className="relative shrink-0 overflow-hidden rounded-[26px] border border-white/10 bg-white/[0.04] p-1.5"
        style={{ width, height }}
      >
        {content}
      </div>
    )
  }

  return (
    <a
      href="#gallery"
      aria-label={`${frame.title} — ${frame.subtitle}. Open the gallery`}
      className="group relative block shrink-0 overflow-hidden rounded-[26px] border border-white/10 bg-white/[0.04] p-1.5 transition-colors duration-300 hover:border-white/25 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9BE600]"
      style={{ width, height }}
    >
      {content}
    </a>
  )
}
