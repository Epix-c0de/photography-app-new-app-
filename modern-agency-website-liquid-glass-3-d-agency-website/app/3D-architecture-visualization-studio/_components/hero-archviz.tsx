import { Button } from "@/components/ui/button"
import Image from "next/image"
import LazyVideo from "@/components/lazy-video"

export function HeroArchviz() {
  const cta = (
    <Button asChild className="rounded-full bg-lime-400 px-6 text-black hover:bg-lime-300">
      <a href="#pricing">Explore the Galleries</a>
    </Button>
  )

  return (
    <section className="relative isolate overflow-hidden">
      <div className="container mx-auto px-4">
        <div className="flex flex-col items-center justify-center py-14 sm:py-20">
          <div className="mb-5 flex items-center gap-2">
            <Image src="/icons/picpeak-white.svg" alt="Epix Visuals logo" width={32} height={32} className="h-8 w-8" />
            <p className="text-sm uppercase tracking-[0.25em] text-lime-300/80">galleries</p>
          </div>

          {/* H1 */}
          <h1 className="mt-3 text-center text-4xl font-extrabold tracking-tight sm:text-5xl md:text-6xl">
            <span className="block">BEAUTIFUL</span>
            <span className="block text-lime-300 drop-shadow-[0_0_20px_rgba(132,204,22,0.35)]">CLIENT</span>
            <span className="block">GALLERIES</span>
          </h1>

          {/* H2 */}
          <p className="mt-4 max-w-2xl text-center text-sm text-white/80 sm:text-base">
            Private, password-protected and branded galleries for sharing finished photographs with clients — mobile-optimised, shareable and beautifully presented.
          </p>

          <div className="mt-6">{cta}</div>

          {/* Sample grid (kept from original for parity) */}
          <div className="mt-10 grid w-full gap-4 grid-cols-1 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            {archvizCards.map((p, i) => {
              const visibility = i <= 2 ? "block" : i === 3 ? "hidden md:block" : i === 4 ? "hidden xl:block" : "hidden"
              return (
                <div key={i} className={visibility}>
                  <PhoneCard title={p.title} sub={p.sub} videoSrc={p.videoSrc} />
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

function PhoneCard({
  title,
  sub,
  videoSrc,
}: {
  title: string
  sub: string
  videoSrc?: string
}) {
  return (
    <div className="relative rounded-[28px] glass-border bg-neutral-900 p-2">
      <div className="relative aspect-[9/19] w-full overflow-hidden rounded-2xl bg-black">
        <LazyVideo
          src={
            videoSrc ??
            "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Timeline%201-Ku3Y2Hgaw8hCiFEFg1ELtYp631rSzR.webm"
          }
          className="absolute inset-0 h-full w-full object-cover"
          autoplay
          loop
          muted
          playsInline
          aria-label={`${title} - ${sub}`}
        />
        <div className="relative z-10 p-3">
          <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-white/20" />
          <div className="space-y-1 px-1">
            {/* H3 */}
            <h3 className="text-3xl font-bold leading-snug text-white/90">{title}</h3>
            <p className="text-xs text-white/70">{sub}</p>
            <div className="mt-3 inline-flex items-center rounded-full bg-black/40 px-2 py-0.5 text-[10px] uppercase tracking-wider text-lime-300">
              Epix Visuals
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const archvizCards = [
  {
    title: "Weddings",
    sub: "From the first look to the last dance — beautifully delivered.",
    videoSrc: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Every%20detail%20counts%2C%20every%20frame%20matters%21Every%20stage%20of%20the%20process%20is%20done%20with%20care.%20From%20plac-0aQhUmeIEWI32BfXyNdANQy72OkyTw.mp4",
  },
  {
    title: "Corporate",
    sub: "Conference and brand event galleries for every team.",
    videoSrc: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/interior-K4oSxppSecydQwbsEP3MkhQM7FU54u.mp4",
  },
  {
    title: "Graduations",
    sub: "Celebrate the milestone with a gallery to keep.",
    videoSrc: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Cinematic-o21Pr562TclgLhHHER6gvzHRNBUnj2.mp4",
  },
  {
    title: "Birthdays",
    sub: "Every guest, every memory, in one place.",
  },
  {
    title: "Portraits",
    sub: "Studio and lifestyle sessions, presented beautifully.",
  },
]
