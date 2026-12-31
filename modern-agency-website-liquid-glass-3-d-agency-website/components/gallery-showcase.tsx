"use client"

import { useState } from "react"
import Image from "next/image"
import { Play, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import LazyVideo from "./lazy-video"

type Film = {
  id: string
  title: string
  subtitle: string
  src: string
  poster: string
  alt: string
  tileClass: string
}

type Still = {
  id: string
  title: string
  subtitle: string
  src: string
  alt: string
  fit?: "cover" | "contain"
  light?: boolean
}

type GalleryItem = {
  id: string
  kind: "film" | "still"
  title: string
  subtitle: string
  src: string
  poster?: string
  alt: string
  width: number
  height: number
}

type Filter = "all" | "film" | "still"

const films: Film[] = [
  {
    id: "the-edit",
    title: "The edit",
    subtitle: "RAW to gallery-ready",
    src: "/media/shoot-vertical.mp4",
    poster: "/media/shoot-vertical.jpg",
    alt: "A photographer colour-grading a portrait on a desktop monitor in Lightroom",
    tileClass: "col-span-2 aspect-[4/5] lg:col-span-1 lg:row-span-2 lg:aspect-auto",
  },
  {
    id: "last-light",
    title: "Last light",
    subtitle: "On location · chasing golden hour",
    src: "/media/story-04.mp4",
    poster: "/media/story-04.jpg",
    alt: "A photographer framing a shot outdoors as dusk settles over the trees",
    tileClass: "col-span-2 aspect-video lg:col-span-2 lg:row-span-2 lg:aspect-auto",
  },
  {
    id: "streetside",
    title: "Streetside",
    subtitle: "Handheld · city centre",
    src: "/media/story-01.mp4",
    poster: "/media/story-01.jpg",
    alt: "A photographer crouching low to frame a street shot with a DSLR",
    tileClass: "col-span-1 aspect-video lg:row-span-1 lg:aspect-auto",
  },
  {
    id: "blossom-season",
    title: "Blossom season",
    subtitle: "Spring portrait session",
    src: "/media/story-03.mp4",
    poster: "/media/story-03.jpg",
    alt: "A photographer in a denim jacket shooting upward through cherry blossoms",
    tileClass: "col-span-1 aspect-video lg:row-span-1 lg:aspect-auto",
  },
  {
    id: "second-opinion",
    title: "Second opinion",
    subtitle: "Behind the scenes",
    src: "/media/story-02.mp4",
    poster: "/media/story-02.jpg",
    alt: "Two photographers looking down at the camera together after a shoot",
    tileClass: "col-span-2 aspect-video lg:col-span-1 lg:row-span-1 lg:aspect-auto",
  },
]

const stills: Still[] = [
  {
    id: "in-the-studio",
    title: "In the studio",
    subtitle: "Portrait session",
    src: "/media/studio-shoot.jpg",
    alt: "A photographer framing a seated model with a camera in a bright white studio",
  },
  {
    id: "the-retouch",
    title: "The retouch",
    subtitle: "Post-production",
    src: "/media/editing-desk.jpg",
    alt: "A laptop running video editing software on a desk with a timeline and preview monitor",
  },
  {
    id: "sideline",
    title: "Sideline",
    subtitle: "Sports",
    src: "/media/game-day.jpg",
    alt: "A sports photographer crouching on the sideline with a telephoto lens",
  },
  {
    id: "field-notes",
    title: "Field notes",
    subtitle: "Editorial",
    src: "/media/on-assignment.jpg",
    alt: "A smiling photographer resting a large telephoto lens on her shoulder",
  },
  {
    id: "low-light",
    title: "Low light",
    subtitle: "Portrait",
    src: "/media/faceless.jpg",
    alt: "Black-and-white portrait of a hooded photographer aiming a camera at the viewer",
  },
  {
    id: "the-kit",
    title: "The kit",
    subtitle: "Gear",
    src: "/media/camera-kit.png",
    alt: "A Canon DSLR with an 85mm lens photographed on a white background",
    fit: "contain",
    light: true,
  },
]

const filters: { id: Filter; label: string; count: number }[] = [
  { id: "all", label: "Everything", count: films.length + stills.length },
  { id: "film", label: "Film", count: films.length },
  { id: "still", label: "Stills", count: stills.length },
]

export function GalleryShowcase() {
  const [filter, setFilter] = useState<Filter>("all")
  const [selected, setSelected] = useState<GalleryItem | null>(null)

  const showFilms = filter === "all" || filter === "film"
  const showStills = filter === "all" || filter === "still"

  const openFilm = (film: Film) =>
    setSelected({
      ...film,
      kind: "film",
      width: film.id === "the-edit" ? 720 : 1280,
      height: film.id === "the-edit" ? 1280 : 720,
    })

  const openStill = (still: Still) =>
    setSelected({
      ...still,
      kind: "still",
      poster: undefined,
      width: 1600,
      height: 2000,
    })

  return (
    <section id="gallery" aria-labelledby="gallery-heading" className="container mx-auto px-4 py-16 sm:py-20">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-[11px] font-medium uppercase tracking-[0.25em] text-lime-300/80">Client gallery preview</p>
          <h2
            id="gallery-heading"
            className="mt-3 text-balance text-4xl font-extrabold tracking-tight text-white sm:text-5xl"
          >
            Every shoot. <span className="text-lime-300">One beautiful gallery.</span>
          </h2>
          <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-neutral-300">
            A look inside the gallery your clients see: films, stills and the moments in between — ready to browse,
            favourite and download.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter gallery"
          className="inline-flex w-fit shrink-0 rounded-full border border-white/15 bg-black/40 p-1 backdrop-blur-xl"
        >
          {filters.map((option) => {
            const active = filter === option.id
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(option.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300",
                  active ? "bg-lime-400 text-black" : "text-white/70 hover:text-white",
                )}
              >
                {option.label}
                <span className={cn("text-[10px]", active ? "text-black/60" : "text-white/40")}>{option.count}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-10 space-y-10">
        {showFilms && (
          <div>
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h3 className="text-xs font-medium uppercase tracking-[0.25em] text-white/55">The reel</h3>
              <p className="hidden text-xs text-neutral-500 sm:block">
                Silent previews · open any frame for a closer look
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:auto-rows-[148px] lg:grid-cols-5 lg:gap-4 xl:auto-rows-[170px]">
              {films.map((film) => (
                <button
                  key={film.id}
                  type="button"
                  onClick={() => openFilm(film)}
                  aria-label={`Open film: ${film.title}`}
                  className={cn(
                    "group relative overflow-hidden rounded-2xl border border-white/10 bg-neutral-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300 focus-visible:ring-offset-2 focus-visible:ring-offset-black",
                    film.tileClass,
                  )}
                >
                  <LazyVideo
                    src={film.src}
                    poster={film.poster}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    autoplay
                    loop
                    muted
                    playsInline
                    aria-label={film.alt}
                  />
                  <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-white backdrop-blur">
                    <Play className="size-2.5 fill-lime-300 text-lime-300" aria-hidden="true" />
                    Film
                  </span>
                  <span className="absolute inset-x-0 bottom-0 block p-4">
                    <span className="block text-base font-semibold leading-tight text-white sm:text-lg">
                      {film.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-white/70">{film.subtitle}</span>
                  </span>
                </button>
              ))}

              <div className="hidden items-center justify-center rounded-2xl border border-lime-300/20 bg-lime-300/[0.06] p-5 lg:col-span-1 lg:row-span-1 lg:flex">
                <p className="text-pretty text-sm font-medium leading-relaxed text-white/85">
                  Shot in the field. <span className="text-lime-300">Proofed, shared and delivered</span> in one place.
                </p>
              </div>
            </div>
          </div>
        )}

        {showStills && (
          <div>
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h3 className="text-xs font-medium uppercase tracking-[0.25em] text-white/55">The stills</h3>
              <p className="hidden text-xs text-neutral-500 sm:block">Open any frame to view it full size</p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
              {stills.map((still) => (
                <button
                  key={still.id}
                  type="button"
                  onClick={() => openStill(still)}
                  aria-label={`Open still: ${still.title} — ${still.alt}`}
                  className={cn(
                    "group relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/10 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300 focus-visible:ring-offset-2 focus-visible:ring-offset-black",
                    still.light ? "bg-[#f1efe9]" : "bg-neutral-900",
                  )}
                >
                  <Image
                    src={still.src}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 200px, (min-width: 640px) 30vw, 45vw"
                    className={cn(
                      "transition-transform duration-700 group-hover:scale-[1.04]",
                      still.fit === "contain" ? "object-contain p-4" : "object-cover",
                    )}
                  />

                  {still.light ? (
                    <span className="absolute inset-x-0 bottom-0 block p-3">
                      <span className="block text-sm font-semibold leading-tight text-neutral-900">{still.title}</span>
                      <span className="mt-0.5 block text-[11px] text-neutral-600">{still.subtitle}</span>
                    </span>
                  ) : (
                    <>
                      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                      <span className="absolute inset-x-0 bottom-0 block p-3">
                        <span className="block text-sm font-semibold leading-tight text-white">{still.title}</span>
                        <span className="mt-0.5 block text-[11px] text-white/70">{still.subtitle}</span>
                      </span>
                    </>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-10 flex justify-center">
        <Button
          asChild
          variant="outline"
          className="rounded-full border-white/20 bg-transparent px-6 text-white hover:bg-white/10 hover:text-white"
        >
          <a href="#pricing">Explore the platform</a>
        </Button>
      </div>

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-5xl gap-0 overflow-hidden border-white/10 bg-neutral-950 p-0 text-white sm:max-w-5xl"
        >
          {selected && (
            <>
              <DialogClose className="absolute right-4 top-4 z-10 inline-flex size-9 items-center justify-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300">
                <X className="size-4" aria-hidden="true" />
                <span className="sr-only">Close</span>
              </DialogClose>

              <div className="flex max-h-[72vh] items-center justify-center overflow-hidden bg-black">
                {selected.kind === "film" ? (
                  <video
                    key={selected.id}
                    src={selected.src}
                    poster={selected.poster}
                    controls
                    autoPlay
                    loop
                    muted
                    playsInline
                    ref={(el) => {
                      if (!el) return
                      el.muted = true
                      void el.play().catch(() => {})
                    }}
                    className="mx-auto block max-h-[72vh] w-full object-contain"
                  >
                    Your browser does not support the video tag.
                  </video>
                ) : (
                  <Image
                    key={selected.id}
                    src={selected.src}
                    alt={selected.alt}
                    width={selected.width}
                    height={selected.height}
                    className="h-auto max-h-[72vh] w-auto max-w-full object-contain"
                  />
                )}
              </div>

              <div className="flex items-start gap-6 border-t border-white/10 px-5 py-4 sm:px-6">
                <div>
                  <DialogTitle className="text-base font-semibold leading-tight text-white">
                    {selected.title}
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-sm leading-relaxed text-neutral-400">
                    {selected.subtitle}
                  </DialogDescription>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
