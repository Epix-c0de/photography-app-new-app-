"use client"

import Image from "next/image"
import { Star } from "lucide-react"
import { MotionConfig, motion } from "framer-motion"

// To feature your own photographers, replace the photo files in /public/media/reviews/
// (square portraits work best) and edit the name, role, location and quote below.
const REVIEWS = [
  {
    name: "Maya Kapoor",
    role: "Wedding photographer",
    location: "Jaipur",
    quote: "I delivered a three-day wedding before I'd left the venue. My clients were picking favourites from the car.",
    photo: "/media/reviews/maya.jpg",
    photoAlt: "Maya Kapoor smiling with her mirrorless camera on a rooftop at golden hour",
    rating: 5,
  },
  {
    name: "Daniel Okafor",
    role: "Live events & concerts",
    location: "London",
    quote: "The proofing list is the real magic. No more screenshots in chat — just one clean list of selects to edit.",
    photo: "/media/reviews/daniel.jpg",
    photoAlt: "Daniel Okafor holding a DSLR with a long lens in a dim concert venue",
    rating: 5,
  },
  {
    name: "Amara Mensah",
    role: "Portrait studio",
    location: "Accra",
    quote: "My galleries finally look like my brand. The links feel like part of my website, not a file dump.",
    photo: "/media/reviews/amara.jpg",
    photoAlt: "Amara Mensah holding a film camera beside a bright studio window",
    rating: 5,
  },
  {
    name: "Kofi Bennett",
    role: "Sports photographer",
    location: "Manchester",
    quote: "Match day uploads at half-time. The coaches had their selects before the final whistle.",
    photo: "/media/reviews/kofi.jpg",
    photoAlt: "Kofi Bennett kneeling on a running track at golden hour with a telephoto camera",
    rating: 5,
  },
  {
    name: "Elena Duarte",
    role: "Editorial & weddings",
    location: "Lisbon",
    quote: "Bulk downloads that don't fall over on 800 RAW files. That alone paid for the plan.",
    photo: "/media/reviews/elena.jpg",
    photoAlt: "Elena Duarte with a medium-format camera in a sunlit field at sunset",
    rating: 5,
  },
  {
    name: "Ravi Sharma",
    role: "Street & events",
    location: "Mumbai",
    quote: "Set up in an evening on my own domain. The mobile app means I answer clients from the metro.",
    photo: "/media/reviews/ravi.jpg",
    photoAlt: "Ravi Sharma laughing with a mirrorless camera on a busy old city street",
    rating: 5,
  },
]

function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className={`size-3.5 ${index < rating ? "fill-lime-300 text-lime-300" : "text-white/25"}`}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}

export function Reviews() {
  return (
    <section id="reviews" className="text-white">
      <div className="container mx-auto px-4 py-16 sm:py-24">
        <MotionConfig reducedMotion="user">
          <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-lime-300/40 bg-black/50 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.2em] text-lime-300 backdrop-blur">
              Reviews
            </span>
            <h2 className="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">
              Loved by the photographers who deliver with Epix Visuals.
            </h2>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-full border border-white/10 bg-white/[0.04] px-5 py-2.5 backdrop-blur">
              <span className="text-2xl font-bold leading-none text-lime-300">4.9</span>
              <Stars rating={5} />
              <span className="text-xs text-neutral-400">Average rating from studios on the platform</span>
            </div>
          </div>

          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {REVIEWS.map((review, index) => (
              <motion.li
                key={review.name}
                initial={{ opacity: 0, y: 32 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.6, delay: (index % 3) * 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="h-full"
              >
                <figure className="group flex h-full flex-col overflow-hidden rounded-[26px] border border-white/10 bg-white/[0.04] p-1.5 backdrop-blur-xl transition-colors duration-300 hover:border-white/20">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-[20px] bg-neutral-900">
                    <Image
                      src={review.photo}
                      alt={review.photoAlt}
                      fill
                      sizes="(min-width: 1024px) 380px, (min-width: 640px) 48vw, 92vw"
                      className="object-cover object-center transition-transform duration-700 group-hover:scale-[1.04]"
                    />
                    <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                    <figcaption className="absolute inset-x-0 bottom-0 p-4">
                      <span className="block text-base font-semibold leading-tight text-white">{review.name}</span>
                      <span className="mt-0.5 block text-xs text-white/70">
                        {review.role} · {review.location}
                      </span>
                    </figcaption>
                  </div>

                  <div className="flex flex-1 flex-col gap-3 px-3 pb-4 pt-4">
                    <Stars rating={review.rating} />
                    <blockquote className="text-pretty text-sm leading-relaxed text-neutral-200">
                      &ldquo;{review.quote}&rdquo;
                    </blockquote>
                  </div>
                </figure>
              </motion.li>
            ))}
          </ul>
        </MotionConfig>
      </div>
    </section>
  )
}
