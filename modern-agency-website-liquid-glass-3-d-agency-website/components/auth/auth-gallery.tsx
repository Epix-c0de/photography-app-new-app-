"use client"

import { useEffect, useState } from "react"
import Image from "next/image"

type Gallery = {
  src: string
  title: string
  position: string
}

const GALLERIES: Gallery[] = [
  { src: "/media/studio-shoot.jpg", title: "On set", position: "50% 32%" },
  { src: "/media/game-day.jpg", title: "Match day", position: "50% 45%" },
  { src: "/media/faceless.jpg", title: "After dark", position: "50% 32%" },
  { src: "/media/on-assignment.jpg", title: "On assignment", position: "50% 35%" },
  { src: "/media/editing-desk.jpg", title: "The edit", position: "50% 50%" },
]

const ROTATE_MS = 5000

export function AuthGallery() {
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const id = window.setInterval(() => {
      setActive((current) => (current + 1) % GALLERIES.length)
    }, ROTATE_MS)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="absolute inset-0 overflow-hidden">
      {GALLERIES.map((gallery, index) => (
        <Image
          key={gallery.src}
          src={gallery.src}
          alt=""
          aria-hidden="true"
          fill
          priority={index === 0}
          sizes="(min-width: 1024px) 50vw, 100vw"
          style={{ objectPosition: gallery.position }}
          className={`object-cover transition-[opacity,transform] duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            index === active ? "scale-100 opacity-85" : "scale-[1.07] opacity-0"
          }`}
        />
      ))}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent lg:bg-gradient-to-br lg:from-black/85 lg:via-black/45 lg:to-purple-950/30" />

      <div className="pointer-events-none absolute right-3 top-3 lg:right-6 lg:top-6">
        <div className="relative flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-3 py-1.5 backdrop-blur">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime-300" aria-hidden="true" />
          <span className="sr-only" aria-live="polite">
            Now showing the {GALLERIES[active].title} gallery
          </span>
          <span className="grid" aria-hidden="true">
            {GALLERIES.map((gallery, index) => (
              <span
                key={gallery.title}
                className={`col-start-1 row-start-1 whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.2em] text-white/85 transition-opacity duration-700 motion-reduce:transition-none ${
                  index === active ? "opacity-100" : "opacity-0"
                }`}
              >
                {gallery.title}
              </span>
            ))}
          </span>
        </div>
      </div>
    </div>
  )
}
