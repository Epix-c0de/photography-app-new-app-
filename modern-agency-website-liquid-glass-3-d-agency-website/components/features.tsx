"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import { Star } from "lucide-react"
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

interface FeaturesContent {
  title: string
  subtitle: string
}

const defaultContent: FeaturesContent = {
  title: "A more professional way to deliver your photography.",
  subtitle: "From event galleries to client selections and downloads",
}

const SPRING = { stiffness: 140, damping: 26, mass: 0.4, restDelta: 0.0005 }

export function Features() {
  const [content, setContent] = useState<FeaturesContent>(defaultContent)
  const sectionRef = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    const savedContent = localStorage.getItem("picpeak-content")
    if (savedContent) {
      try {
        const parsed = JSON.parse(savedContent)
        if (parsed.features) {
          setContent(parsed.features)
        }
      } catch (error) {
        console.error("Error parsing saved content:", error)
      }
    }
  }, [])

  // The global stylesheet turns <body> into the scroll container, so reveal progress is read from it.
  const scrollContainerRef = useRef<HTMLElement | null>(null)
  if (!scrollContainerRef.current && typeof document !== "undefined") {
    scrollContainerRef.current = document.body
  }

  const { scrollYProgress } = useScroll({
    container: scrollContainerRef,
    target: sectionRef,
    offset: ["start 0.92", "start 0.12"],
  })
  const progress = useSpring(scrollYProgress, SPRING)

  const headingOpacity = useTransform(progress, [0, 0.2], [0, 1])
  const headingY = useTransform(progress, [0, 0.25], [44, 0])

  const leftCardOpacity = useTransform(progress, [0.1, 0.34], [0, 1])
  const leftCardX = useTransform(progress, [0.1, 0.48], [-120, 0])
  const leftPhotoOneOpacity = useTransform(progress, [0.32, 0.52], [0, 1])
  const leftPhotoOneY = useTransform(progress, [0.32, 0.58], [44, 0])
  const leftPhotoTwoOpacity = useTransform(progress, [0.44, 0.64], [0, 1])
  const leftPhotoTwoY = useTransform(progress, [0.44, 0.7], [54, 0])

  const rightCardOpacity = useTransform(progress, [0.36, 0.6], [0, 1])
  const rightCardX = useTransform(progress, [0.36, 0.74], [120, 0])
  const ratingOpacity = useTransform(progress, [0.62, 0.8], [0, 1])
  const ratingY = useTransform(progress, [0.62, 0.86], [28, 0])
  const rightPhotoOneOpacity = useTransform(progress, [0.7, 0.86], [0, 1])
  const rightPhotoOneY = useTransform(progress, [0.7, 0.9], [44, 0])
  const rightPhotoTwoOpacity = useTransform(progress, [0.8, 0.96], [0, 1])
  const rightPhotoTwoY = useTransform(progress, [0.8, 1], [54, 0])

  const reveal = (style: Record<string, unknown>) => (reduced ? undefined : style)

  return (
    <section id="features" ref={sectionRef} className="container mx-auto px-4 py-16 sm:py-24">
      <motion.h2
        className="mb-10 text-balance text-center text-4xl font-extrabold tracking-tight text-white sm:text-5xl"
        style={reveal({ opacity: headingOpacity, y: headingY })}
      >
        {content.title}
      </motion.h2>

      <div className="grid items-stretch gap-5 md:grid-cols-2 md:gap-6">
        {/* Built for photographers */}
        <motion.div className="hidden md:block" style={reveal({ opacity: leftCardOpacity, x: leftCardX })}>
          <Card className="liquid-glass h-full border border-white/15">
            <CardHeader>
              <p className="text-[11px] tracking-widest text-white/80">BUILT FOR PHOTOGRAPHERS</p>
              <CardTitle className="mt-1 text-xl text-white">Organise every event, share it beautifully</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <motion.div
                  className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/10"
                  style={reveal({ opacity: leftPhotoOneOpacity, y: leftPhotoOneY })}
                >
                  <Image
                    src="/media/studio-shoot.jpg"
                    alt="A photographer framing a seated model during a studio portrait session"
                    fill
                    className="object-cover"
                    sizes="(min-width: 768px) 240px, 45vw"
                  />
                </motion.div>
                <motion.div
                  className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/10"
                  style={reveal({ opacity: leftPhotoTwoOpacity, y: leftPhotoTwoY })}
                >
                  <Image
                    src="/media/editing-desk.jpg"
                    alt="A laptop editing timeline beside a pink keyboard at a retoucher desk"
                    fill
                    className="object-cover"
                    sizes="(min-width: 768px) 240px, 45vw"
                  />
                </motion.div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Client love */}
        <motion.div style={reveal({ opacity: rightCardOpacity, x: rightCardX })}>
          <Card className="liquid-glass h-full border border-white/15">
            <CardHeader>
              <p className="text-[11px] tracking-widest text-white/80">CLIENT LOVE</p>
              <CardTitle className="mt-1 text-xl text-white">
                Clients browse, favourite and comment in a private, branded gallery.
              </CardTitle>
            </CardHeader>
            <CardContent>
              <motion.div
                className="mb-6 flex items-end gap-4"
                style={reveal({ opacity: ratingOpacity, y: ratingY })}
              >
                <div className="text-5xl font-bold text-lime-300">4.9</div>
                <div className="flex items-center gap-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-5 w-5 fill-lime-300 text-lime-300" />
                  ))}
                </div>
              </motion.div>
              <div className="grid grid-cols-2 gap-4">
                <motion.div
                  className="relative aspect-[4/3] overflow-hidden rounded-xl border border-white/10"
                  style={reveal({ opacity: rightPhotoOneOpacity, y: rightPhotoOneY })}
                >
                  <Image
                    src="/media/game-day.jpg"
                    alt="A sports photographer crouching on the sideline with a telephoto lens"
                    fill
                    className="object-cover"
                    sizes="(min-width: 768px) 280px, 45vw"
                  />
                </motion.div>
                <motion.div
                  className="relative aspect-[4/3] overflow-hidden rounded-xl border border-white/10"
                  style={reveal({ opacity: rightPhotoTwoOpacity, y: rightPhotoTwoY })}
                >
                  <Image
                    src="/media/on-assignment.jpg"
                    alt="A photographer on assignment with a telephoto lens resting on her shoulder"
                    fill
                    className="object-cover"
                    sizes="(min-width: 768px) 280px, 45vw"
                  />
                </motion.div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </section>
  )
}
