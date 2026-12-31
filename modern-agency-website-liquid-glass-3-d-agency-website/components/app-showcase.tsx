"use client"

import { useRef } from "react"
import Image from "next/image"
import { Heart } from "lucide-react"
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion"
import LazyVideo from "./lazy-video"

type Screen = "live" | "picks" | "delivery"

type Step = {
  eyebrow: string
  title: string
  body: string
  chip: string
  captionTitle: string
  captionBody: string
  screen: Screen
}

const STEPS: Step[] = [
  {
    eyebrow: "On the day",
    title: "Your galleries, in your pocket.",
    body: "Publish the best frames before the confetti settles. Upload selects, share one link and watch the gallery come alive in real time.",
    chip: "Epix Visuals",
    captionTitle: "Live gallery",
    captionBody: "248 photos · syncing now",
    screen: "live",
  },
  {
    eyebrow: "Client proofing",
    title: "Approve picks from anywhere.",
    body: "Clients favourite, comment and rate on their phone. You get one clean list of what to edit and what to deliver.",
    chip: "Favourites · 12",
    captionTitle: "Maya picked 12",
    captionBody: "“Love 041, 063 and 118 — can we warm them up?”",
    screen: "picks",
  },
  {
    eyebrow: "Delivery",
    title: "One link. Full resolution.",
    body: "Send branded downloads that expire on your terms, with every open, download and share traced back to you.",
    chip: "Download ready",
    captionTitle: "Delivered in 2 taps",
    captionBody: "Full resolution · 4.2 GB · expires in 30 days",
    screen: "delivery",
  },
]

// Each step owns a short slice of scroll, and every transform below is scrubbed
// straight from scroll progress, so the stage answers every scroll tick instead
// of waiting for a step boundary.
const STEP_SCROLL_DVH = 42
const EDGE_FADE = 0.04
// Share of each step spent rolling from one copy panel to the next.
const REEL_ROLL = 0.2
// Below md the stage sizes the device by the height it has left, so the mockup
// fills the phone screen instead of sitting small in the middle of it.
const PHONE_SIZE =
  "aspect-[9/19] h-full max-h-[560px] w-auto md:h-auto md:max-h-none md:w-[236px] lg:w-[272px]"

function stepRanges(index: number, count: number) {
  const start = index / count
  const end = (index + 1) / count
  const isFirst = index === 0
  const isLast = index === count - 1
  const input = isFirst
    ? [0, end - EDGE_FADE, end + EDGE_FADE]
    : isLast
      ? [start - EDGE_FADE, start + EDGE_FADE, 1]
      : [start - EDGE_FADE, start + EDGE_FADE, end - EDGE_FADE, end + EDGE_FADE]
  return { input, isFirst, isLast }
}

function stepOpacity(isFirst: boolean, isLast: boolean) {
  if (isFirst) return [1, 1, 0]
  if (isLast) return [0, 1, 1]
  return [0, 1, 1, 0]
}

// Panel index the copy reel sits on for a given scroll progress: it holds still
// through the middle of a step and rolls to the next panel across the boundary.
function reelPosition(progress: number) {
  const shifted = progress * STEPS.length - REEL_ROLL
  const whole = Math.floor(shifted)
  const fraction = shifted - whole
  const roll = Math.min(1, Math.max(0, (fraction - (1 - 2 * REEL_ROLL)) / (2 * REEL_ROLL)))
  return Math.min(STEPS.length - 1, Math.max(0, whole + roll))
}

function StepCopy({ step }: { step: Step }) {
  return (
    <div className="text-center md:text-left">
      <span className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.24em] text-lime-300">
        <span className="h-px w-6 bg-lime-300/60" aria-hidden="true" />
        {step.eyebrow}
      </span>
      <h3 className="mt-2.5 text-balance text-[23px] font-extrabold leading-[1.05] tracking-tight text-white md:mt-3 md:text-4xl lg:text-5xl">
        {step.title}
      </h3>
      <p className="mx-auto mt-2.5 max-w-md text-pretty text-[13px] leading-[1.55] text-neutral-300 md:mx-0 md:mt-3 md:text-base md:leading-relaxed">
        {step.body}
      </p>
    </div>
  )
}

function CopyReel({ progress }: { progress: MotionValue<number> }) {
  const y = useTransform(progress, (value) => `${(-reelPosition(value) / STEPS.length) * 100}%`)

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent)",
        maskImage: "linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent)",
      }}
    >
      <motion.div className="w-full" style={{ height: `${STEPS.length * 100}%`, y }}>
        {STEPS.map((step) => (
          <div
            key={step.screen}
            className="flex items-center justify-center md:justify-start"
            style={{ height: `${100 / STEPS.length}%` }}
          >
            <StepCopy step={step} />
          </div>
        ))}
      </motion.div>
    </div>
  )
}

function ScreenMedia({ step }: { step: Step }) {
  if (step.screen === "live") {
    return (
      <>
        <LazyVideo
          src="/media/shoot-vertical.mp4"
          poster="/media/shoot-vertical.jpg"
          className="absolute inset-0 h-full w-full object-cover"
          autoplay
          loop
          muted
          playsInline
          aria-label="A photographer colour-grading a portrait in Lightroom, shown inside the Epix Visuals phone mockup"
        />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-black/35" />
      </>
    )
  }

  const picks = step.screen === "picks"
  return (
    <>
      <Image
        src={picks ? "/media/studio-shoot.jpg" : "/media/on-assignment.jpg"}
        alt=""
        aria-hidden="true"
        fill
        sizes="(min-width: 1024px) 272px, (min-width: 768px) 236px, 50vw"
        className={`object-cover ${picks ? "object-[50%_38%]" : "object-[50%_22%]"}`}
      />
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-black/55" />
    </>
  )
}

function ScreenChrome({ step }: { step: Step }) {
  return (
    <div className="relative flex h-full flex-col justify-between p-3.5 md:p-4">
      <div>
        <div className="mx-auto mb-2.5 h-1.5 w-12 rounded-full bg-white/30" aria-hidden="true" />
        <span className="inline-flex items-center whitespace-nowrap rounded-full border border-lime-300/30 bg-black/55 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-lime-300 backdrop-blur md:text-[11px]">
          {step.chip}
        </span>
      </div>

      {step.screen === "picks" && (
        <ul className="grid gap-1.5">
          {["041", "063", "118"].map((frame) => (
            <li
              key={frame}
              className="flex items-center justify-between rounded-lg border border-white/15 bg-black/50 px-2 py-1.5 text-[10px] text-white/75 backdrop-blur md:text-[11px]"
            >
              <span>{`EPX_${frame}.jpg`}</span>
              <Heart className="size-3 fill-lime-300 text-lime-300" aria-hidden="true" />
            </li>
          ))}
        </ul>
      )}

      <div>
        {step.screen === "delivery" && (
          <div className="mb-2.5 h-1 w-full overflow-hidden rounded-full bg-white/20" aria-hidden="true">
            <span className="block h-full w-2/3 rounded-full bg-lime-300" />
          </div>
        )}
        <p className="text-[17px] font-bold leading-tight text-white md:text-lg">{step.captionTitle}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-white/70 md:text-[12px]">{step.captionBody}</p>
      </div>
    </div>
  )
}

function ScreenLayer({
  step,
  index,
  count,
  progress,
}: {
  step: Step
  index: number
  count: number
  progress: MotionValue<number>
}) {
  const { input, isFirst, isLast } = stepRanges(index, count)
  const opacity = useTransform(progress, input, stepOpacity(isFirst, isLast))
  const mediaScale = useTransform(progress, [index / count, (index + 1) / count], [1.08, 1])

  return (
    <motion.div className="absolute inset-0" style={{ opacity }}>
      <motion.div className="absolute inset-0" style={{ scale: mediaScale }}>
        <ScreenMedia step={step} />
      </motion.div>
      <ScreenChrome step={step} />
    </motion.div>
  )
}

function PhoneFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`relative rounded-[38px] border border-white/15 bg-white/[0.06] p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl ${className ?? ""}`}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[30px] bg-black">{children}</div>
    </div>
  )
}

function PhoneStage({ progress, strength }: { progress: MotionValue<number>; strength: number }) {
  const rotateY = useTransform(progress, [0, 1], [9 * strength, -9 * strength])
  const rotateX = useTransform(progress, [0, 1], [5 * strength, -3 * strength])
  const y = useTransform(progress, [0, 1], [14 * strength, -14 * strength])
  // The device dips at each copy hand-off and rises to full size on the step itself.
  const scale = useTransform(progress, (value) => 0.94 + 0.06 * Math.sin(Math.PI * value * STEPS.length) ** 2)

  return (
    <motion.div className={PHONE_SIZE} style={{ rotateX, rotateY, y, scale, transformPerspective: 1200 }}>
      <PhoneFrame className="h-full w-full">
        {STEPS.map((step, index) => (
          <ScreenLayer key={step.screen} step={step} index={index} count={STEPS.length} progress={progress} />
        ))}
      </PhoneFrame>
    </motion.div>
  )
}

function ProgressSegment({
  index,
  count,
  progress,
}: {
  index: number
  count: number
  progress: MotionValue<number>
}) {
  const scaleX = useTransform(progress, [index / count, (index + 1) / count], [0, 1])

  return (
    <span className="h-1 w-9 overflow-hidden rounded-full bg-white/15 sm:w-14">
      <motion.span className="block h-full w-full origin-left rounded-full bg-lime-300" style={{ scaleX }} />
    </span>
  )
}

function ProgressRail({ progress }: { progress: MotionValue<number> }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-3 flex items-center justify-center gap-1.5 md:bottom-7"
      aria-hidden="true"
    >
      {STEPS.map((step, index) => (
        <ProgressSegment key={step.screen} index={index} count={STEPS.length} progress={progress} />
      ))}
    </div>
  )
}

function StaticShowcase() {
  return (
    <section id="app" className="text-white">
      <div className="container mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:py-24 md:grid-cols-2">
        <div className="grid gap-10">
          {STEPS.map((step) => (
            <StepCopy key={step.screen} step={step} />
          ))}
        </div>
        <div className="flex h-[min(68dvh,560px)] justify-center md:h-auto md:justify-end">
          <PhoneFrame className={PHONE_SIZE}>
            <ScreenMedia step={STEPS[0]} />
            <ScreenChrome step={STEPS[0]} />
          </PhoneFrame>
        </div>
      </div>
    </section>
  )
}

function ScrubbedShowcase() {
  const trackRef = useRef<HTMLElement>(null)

  // The global stylesheet turns <body> into the scroll container, so step progress is read from it.
  const scrollContainerRef = useRef<HTMLElement | null>(null)
  if (!scrollContainerRef.current && typeof document !== "undefined") {
    scrollContainerRef.current = document.body
  }

  const { scrollYProgress } = useScroll({
    container: scrollContainerRef,
    target: trackRef,
    offset: ["start start", "end end"],
  })

  return (
    <section
      id="app"
      ref={trackRef}
      className="relative text-white"
      style={{ height: `calc(100dvh + ${STEPS.length * STEP_SCROLL_DVH}dvh)` }}
    >
      <h2 className="sr-only">The Epix Visuals mobile app</h2>
      <ul className="sr-only">
        {STEPS.map((item) => (
          <li key={item.title}>
            {item.eyebrow}: {item.title} {item.body}
          </li>
        ))}
      </ul>

      <div className="sticky top-0 h-[100dvh] overflow-hidden">
        <div className="relative mx-auto flex h-full w-full max-w-6xl flex-col items-center gap-2 px-4 pb-4 pt-22 md:grid md:grid-cols-2 md:items-center md:gap-12 md:px-8 md:pb-0 md:pt-0">
          <div className="flex min-h-0 w-full flex-1 items-center justify-center md:col-start-2 md:row-start-1 md:h-auto md:flex-none md:justify-end">
            <PhoneStage progress={scrollYProgress} strength={1} />
          </div>

          <div className="relative h-[172px] w-full shrink-0 md:col-start-1 md:row-start-1 md:h-[300px]">
            <CopyReel progress={scrollYProgress} />
          </div>
        </div>

        <ProgressRail progress={scrollYProgress} />
      </div>
    </section>
  )
}

export function AppShowcase() {
  const reduced = useReducedMotion()

  return reduced ? <StaticShowcase /> : <ScrubbedShowcase />
}
