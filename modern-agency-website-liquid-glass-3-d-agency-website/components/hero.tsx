"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion"
import { HeroFilmStrip } from "@/components/hero-film-strip"

const WORDS = ["BEAUTIFULLY", "SECURELY", "EFFORTLESSLY", "PRIVATELY"]
const WORD_INTERVAL_MS = 3000
// Pinned scroll: the intro opens the video window, then the hold keeps the video
// playing on screen while the reader keeps scrolling before the page moves on.
const PIN_INTRO_PX = 360
const PIN_HOLD_PX = 320
const PIN_SCROLL_PX = PIN_INTRO_PX + PIN_HOLD_PX
const INTRO_END = PIN_INTRO_PX / PIN_SCROLL_PX
const DESKTOP_MIN_WIDTH = 640
const HEADER_CLEARANCE_PX = 88
const STRIP_BOTTOM_PX = 16

const LINE_ONE_FIRST = "YOUR"
const LINE_ONE_SECOND = "PHOTOGRAPHY."
const LINE_THREE = "DELIVERED."
const PARAGRAPH =
  "Galleries, client proofing and delivery for photographers who sweat the details, from the first frame to the final download."
const BUTTON_LABEL = "Explore Epix Visuals"

const WORD_LIME = "#B8F53D"
const BUTTON_LIME = "#9BE600"
const PARAGRAPH_GREY = "#B4B4BC"

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

const clamp = (min: number, value: number, max: number) => Math.min(max, Math.max(min, value))
const lerp = (from: number, to: number, t: number) => from + (to - from) * t

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

function headlineSize(viewportWidth: number) {
  if (viewportWidth < 320) return viewportWidth * 0.11875
  return clamp(38, viewportWidth * 0.04418 + 22.76, 68)
}

function useViewport() {
  const [viewport, setViewport] = useState({ width: 1200, height: 800 })

  useIsomorphicLayoutEffect(() => {
    const update = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    update()
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])

  return viewport
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])

  return reduced
}

type StageMetrics = {
  stackH: number
  line1H: number
  line1W: number
  wordWidths: number[]
}

const EMPTY_METRICS: StageMetrics = { stackH: 0, line1H: 0, line1W: 0, wordWidths: [] }

function sameMetrics(a: StageMetrics, b: StageMetrics) {
  return (
    a.stackH === b.stackH &&
    a.line1H === b.line1H &&
    a.line1W === b.line1W &&
    a.wordWidths.length === b.wordWidths.length &&
    a.wordWidths.every((width, index) => width === b.wordWidths[index])
  )
}

export function Hero() {
  const reducedMotion = usePrefersReducedMotion()

  return (
    <section className="relative isolate text-white" style={{ marginTop: -HEADER_CLEARANCE_PX }}>
      {reducedMotion ? <StaticHero /> : <PinnedHero />}
    </section>
  )
}

function PinnedHero() {
  const trackRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLElement | null>(null)

  // The global stylesheet turns <body> into the scroll container, so pin progress is read from it.
  if (!scrollContainerRef.current && typeof document !== "undefined") {
    scrollContainerRef.current = document.body
  }

  const { scrollYProgress } = useScroll({
    container: scrollContainerRef,
    target: trackRef,
    offset: ["start start", "end end"],
  })
  const progress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    mass: 0.5,
    restDelta: 0.0005,
    restSpeed: 0.001,
  })

  return (
    <div ref={trackRef} className="relative" style={{ height: `calc(100dvh + ${PIN_SCROLL_PX}px)` }}>
      <div className="sticky top-0 h-[100dvh] overflow-hidden">
        <HeroStage progress={progress} reduced={false} />
      </div>
    </div>
  )
}

function StaticHero() {
  const openProgress = useMotionValue(1)

  return (
    <div className="relative h-[100dvh] overflow-hidden">
      <HeroStage progress={openProgress} reduced />
    </div>
  )
}

function HeroStage({ progress, reduced }: { progress: MotionValue<number>; reduced: boolean }) {
  const { width: viewportWidth, height: viewportHeight } = useViewport()
  const [metrics, setMetrics] = useState<StageMetrics>(EMPTY_METRICS)
  const [wordIndex, setWordIndex] = useState(0)

  const stackRef = useRef<HTMLDivElement>(null)
  const line1Ref = useRef<HTMLSpanElement>(null)
  const measureRef = useRef<HTMLSpanElement>(null)

  const measure = useCallback(() => {
    const stack = stackRef.current
    const line1 = line1Ref.current
    const measurer = measureRef.current
    if (!stack || !line1 || !measurer) return

    const next: StageMetrics = {
      stackH: stack.offsetHeight,
      line1H: line1.offsetHeight,
      line1W: line1.offsetWidth,
      wordWidths: WORDS.map((word) => measurer.querySelector<HTMLElement>(`[data-word="${word}"]`)?.offsetWidth ?? 0),
    }
    setMetrics((previous) => (sameMetrics(previous, next) ? previous : next))
  }, [])

  useIsomorphicLayoutEffect(() => {
    measure()
    const observer = new ResizeObserver(measure)
    for (const element of [stackRef.current, line1Ref.current, measureRef.current]) {
      if (element) observer.observe(element)
    }
    window.addEventListener("resize", measure)
    document.fonts?.ready.then(measure).catch(() => {})
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [measure, viewportWidth])

  useEffect(() => {
    if (reduced) {
      setWordIndex(0)
      return
    }
    const id = window.setInterval(() => {
      setWordIndex((current) => (current + 1) % WORDS.length)
    }, WORD_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [reduced])

  const isDesktop = viewportWidth >= DESKTOP_MIN_WIDTH
  const fontSize = headlineSize(viewportWidth)
  const padX = isDesktop ? 28 : 12
  const padY = isDesktop ? 10 : 6
  const lineGap = padY + 4
  const videoWidth = Math.min(isDesktop ? 660 : 340, Math.max(180, viewportWidth - 32))
  const videoHeight = isDesktop ? 270 : 200

  const line1Height = metrics.line1H || (isDesktop ? fontSize : fontSize * 2)
  const wordCenterFromTop = line1Height + lineGap + fontSize / 2
  const minimumLift = line1Height - (wordCenterFromTop - videoHeight / 2) + 6
  const lift = isDesktop ? Math.max(110, minimumLift) : minimumLift
  const line1Width = metrics.line1W || fontSize * 10.5
  const sideShift = isDesktop ? Math.min(110, Math.max(0, (viewportWidth - line1Width) / 2 - 10)) : 14

  const stackHeight = metrics.stackH || fontSize * 3 + 260
  const openHeight = stackHeight + lift * 2
  const openScale = clamp(0.35, (viewportHeight - HEADER_CLEARANCE_PX - 16) / openHeight, 1)

  // At rest the film strip fills the empty space under the CTA, so the closed hero
  // sits in the band above it and grows into the full viewport as the video opens.
  const stripHeight = clamp(132, viewportHeight - HEADER_CLEARANCE_PX - stackHeight - 36, 372)
  const compactBand = viewportHeight - HEADER_CLEARANCE_PX - stripHeight - STRIP_BOTTOM_PX - 16
  const compactScale = clamp(0.45, compactBand / stackHeight, 1)
  const compactShift = -(stripHeight + STRIP_BOTTOM_PX) / 2
  const showStrip = !reduced

  const activeWord = WORDS[wordIndex]
  const measuredWordWidths = metrics.wordWidths
  const targetWordWidth = measuredWordWidths[wordIndex] || Math.round(activeWord.length * fontSize * 0.62)
  const wordWidth = useMotionValue(targetWordWidth)

  useEffect(() => {
    const target = measuredWordWidths[wordIndex] || Math.round(WORDS[wordIndex].length * fontSize * 0.62)
    if (reduced) {
      wordWidth.set(target)
      return
    }
    const controls = animate(wordWidth, target, { duration: 0.5, ease: EASE })
    return () => controls.stop()
  }, [measuredWordWidths, wordIndex, fontSize, reduced, wordWidth])

  const openP = useTransform(progress, [0, INTRO_END], [0, 1])

  const line1X = useTransform(openP, (p) => -sideShift * p)
  const line1Y = useTransform(openP, (p) => -lift * p)
  const lowerX = useTransform(openP, (p) => sideShift * p)
  const lowerY = useTransform(openP, (p) => lift * p)

  const videoOpacity = useTransform(openP, [0.06, 0.6], [0, 1])
  const videoScale = useTransform(progress, [INTRO_END, 1], [1, 1.06])
  const videoClipPath = useTransform(openP, (p) => {
    const open = clamp(0, (p - 0.05) / 0.8, 1)
    const vertical = 38 * (1 - open)
    const horizontal = 30 * (1 - open)
    return `inset(${vertical}% ${horizontal}% ${vertical}% ${horizontal}% round 6px)`
  })

  const frameWidth = useTransform<number, number>([openP, wordWidth], ([p, width]) =>
    lerp(width + padX * 2, videoWidth, p),
  )
  const frameHeight = useTransform(openP, (p) => lerp(fontSize + padY * 2, videoHeight, p))
  const frameX = useTransform(frameWidth, (width) => -width / 2)
  const frameY = useTransform(frameHeight, (height) => -height / 2)

  const stackY = useTransform(openP, (p) => compactShift * (1 - p))
  const stackScale = useTransform(openP, (p) => lerp(compactScale, openScale, p))
  // The strip slides out below the frame across the whole intro, behind the hero
  // copy, instead of cutting away on the first scroll tick.
  const stripOpacity = useTransform(openP, [0.55, 1], [1, 0])
  const stripY = useTransform(openP, [0, 1], [0, stripHeight + STRIP_BOTTOM_PX])
  const stripScale = useTransform(openP, [0, 1], [1, 0.92])
  const stripPointerEvents = useTransform(stripOpacity, (value) => (value < 0.04 ? "none" : "auto"))

  return (
    <div className="relative h-full w-full">
      <div
        className="relative z-10 flex h-full w-full items-center justify-center px-4"
        style={{ paddingTop: HEADER_CLEARANCE_PX }}
      >
        <motion.div
          ref={stackRef}
          className="relative flex w-full flex-col items-center text-center"
          style={{ y: stackY, scale: stackScale }}
        >
          <h1
            className="flex w-full flex-col items-center font-extrabold uppercase leading-none text-white"
            style={{ fontSize, letterSpacing: "-0.04em" }}
          >
            <motion.span ref={line1Ref} className="relative z-20 block" style={{ x: line1X, y: line1Y }}>
              <span className="block sm:inline">{LINE_ONE_FIRST}</span>{" "}
              <span className="block sm:inline">{LINE_ONE_SECOND}</span>
            </motion.span>

            <span
              className="relative z-0 flex w-full items-center justify-center"
              style={{ height: fontSize, marginTop: lineGap, marginBottom: lineGap }}
            >
              <span
                ref={measureRef}
                aria-hidden="true"
                className="pointer-events-none invisible absolute left-0 top-0 inline-flex whitespace-nowrap"
              >
                {WORDS.map((word) => (
                  <span key={word} data-word={word} className="block whitespace-nowrap">
                    {word}
                  </span>
                ))}
              </span>

              <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 block h-0 w-0">
                <motion.span
                  className="absolute left-0 top-0 block overflow-hidden rounded-[6px] bg-neutral-950"
                  style={{
                    width: videoWidth,
                    height: videoHeight,
                    x: -videoWidth / 2,
                    y: -videoHeight / 2,
                    opacity: videoOpacity,
                    clipPath: videoClipPath,
                  }}
                >
                  <motion.span className="block h-full w-full" style={{ scale: videoScale }}>
                    <video
                      className="h-full w-full object-cover"
                      src="/media/hero.mp4"
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="auto"
                      tabIndex={-1}
                      aria-hidden="true"
                    />
                  </motion.span>
                </motion.span>

                <motion.span
                  className="absolute left-0 top-0 z-10 block"
                  style={{ width: frameWidth, height: frameHeight, x: frameX, y: frameY }}
                >
                  <AutofocusBrackets />
                </motion.span>
              </span>

              <span
                className="relative z-10 block h-full w-full"
                style={{
                  color: WORD_LIME,
                  textShadow: "0 6px 28px rgba(0, 0, 0, 0.6), 0 2px 6px rgba(0, 0, 0, 0.45)",
                }}
              >
                {reduced ? (
                  <span className="absolute inset-0 flex items-center justify-center whitespace-nowrap">{WORDS[0]}</span>
                ) : (
                  <AnimatePresence initial={false}>
                    <motion.span
                      key={activeWord}
                      className="absolute inset-0 flex items-center justify-center whitespace-nowrap"
                      initial={{ opacity: 0, filter: "blur(12px)" }}
                      animate={{ opacity: 1, filter: "blur(0px)" }}
                      exit={{ opacity: 0, filter: "blur(12px)" }}
                      transition={{ duration: 0.55, ease: EASE }}
                    >
                      {activeWord}
                    </motion.span>
                  </AnimatePresence>
                )}
              </span>
            </span>

            <motion.span className="relative z-20 block" style={{ x: lowerX, y: lowerY }}>
              {LINE_THREE}
            </motion.span>
          </h1>

          <motion.p
            className="mt-5 w-full max-w-[540px] text-pretty text-[15px] leading-relaxed sm:mt-6 sm:text-base"
            style={{ x: lowerX, y: lowerY, color: PARAGRAPH_GREY }}
          >
            {PARAGRAPH}
          </motion.p>

          <motion.div className="mt-5 sm:mt-7" style={{ x: lowerX, y: lowerY }}>
            <a
              href="#gallery"
              className="inline-flex items-center justify-center rounded-full px-7 py-3 text-[15px] font-semibold text-black transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9BE600]"
              style={{ backgroundColor: BUTTON_LIME }}
            >
              {BUTTON_LABEL}
            </a>
          </motion.div>
        </motion.div>
      </div>

      {showStrip && (
        <motion.div
          className="absolute inset-x-0 z-0 px-3 sm:px-4"
          style={{
            bottom: STRIP_BOTTOM_PX,
            height: stripHeight,
            opacity: stripOpacity,
            y: stripY,
            scale: stripScale,
            pointerEvents: stripPointerEvents,
          }}
        >
          <HeroFilmStrip height={stripHeight} viewportWidth={viewportWidth} />
        </motion.div>
      )}
    </div>
  )
}

function AutofocusBrackets() {
  const arm = "absolute h-[22px] w-[22px] border-[#B8F53D]"
  return (
    <span className="absolute inset-0 block">
      <span className={`${arm} left-0 top-0 border-l-[3px] border-t-[3px]`} />
      <span className={`${arm} right-0 top-0 border-r-[3px] border-t-[3px]`} />
      <span className={`${arm} bottom-0 left-0 border-b-[3px] border-l-[3px]`} />
      <span className={`${arm} bottom-0 right-0 border-b-[3px] border-r-[3px]`} />
    </span>
  )
}
