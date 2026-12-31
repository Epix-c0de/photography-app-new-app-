"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { ArrowUpRight, Instagram, Twitter, Youtube } from "lucide-react"

interface FooterContent {
  tagline: string
  copyright: string
}

const defaultContent: FooterContent = {
  tagline:
    "Epix Visuals is a photography gallery and photo-delivery platform for professional photographers and event organizers — with M-Pesa STK Push payments built in.",
  copyright: "© 2026 — Epix Visuals",
}

const FOOTER_LINKS = [
  { href: "#gallery", label: "Gallery" },
  { href: "#pricing", label: "Pricing" },
  { href: "#app", label: "Mobile App" },
  { href: "#reviews", label: "Reviews" },
  { href: "/faq", label: "FAQ" },
  { href: "/About", label: "About" },
]

const SOCIALS = [
  { href: "#home", label: "Epix Visuals on Instagram", Icon: Instagram },
  { href: "#home", label: "Epix Visuals on X", Icon: Twitter },
  { href: "#home", label: "Epix Visuals on YouTube", Icon: Youtube },
]

export function AppverseFooter() {
  const [content, setContent] = useState<FooterContent>(defaultContent)

  useEffect(() => {
    const savedContent = localStorage.getItem("picpeak-content")
    if (savedContent) {
      try {
        const parsed = JSON.parse(savedContent)
        if (parsed.footer) {
          setContent(parsed.footer)
        }
      } catch (error) {
        console.error("Error parsing saved content:", error)
      }
    }
  }, [])

  return (
    <footer id="contact" className="relative px-3 pb-3 pt-10 text-white sm:px-4 sm:pb-4 sm:pt-24">
      <div className="relative mx-auto overflow-hidden rounded-[28px] sm:rounded-[32px]">
        {/* Backdrop is masked at the top so the page shows through and the card has no top edge */}
        <div
          className="absolute inset-0 bg-neutral-950"
          style={{
            WebkitMaskImage: "linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.5) 96px, #000 240px)",
            maskImage: "linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.5) 96px, #000 240px)",
          }}
        >
          <Image
            src="/media/footer-ridge.jpg"
            alt=""
            aria-hidden="true"
            fill
            sizes="100vw"
            className="object-cover object-center"
          />
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/85 via-black/40 to-black/95 sm:from-black/75 sm:via-black/15 sm:to-black/90" />
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/70 via-transparent to-black/30" />
          <span className="pointer-events-none absolute inset-0 rounded-[28px] ring-1 ring-inset ring-white/10 sm:rounded-[32px]" />
        </div>

        {/* Oversized wordmark rising out of the top fade */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 block select-none text-center text-[26vw] font-extrabold uppercase leading-[0.8] tracking-[-0.05em] text-white/[0.09] sm:text-[34vw] sm:text-white/[0.18]"
          style={{
            WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, rgba(0, 0, 0, 0.35) 20%, #000 58%)",
            maskImage: "linear-gradient(to bottom, transparent 0%, rgba(0, 0, 0, 0.35) 20%, #000 58%)",
          }}
        >
          Epix
        </span>

        <div className="relative z-10 flex flex-col gap-5 px-5 pb-5 pt-20 sm:min-h-[600px] sm:justify-end sm:gap-10 sm:p-10 sm:pt-24 lg:min-h-[660px] lg:p-12 lg:pt-24">
          <div className="flex flex-col gap-5 sm:gap-10 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-3 sm:max-w-md sm:gap-5">
              <Link
                href="/"
                className="inline-flex w-fit items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:gap-2.5"
              >
                <span className="inline-flex size-8 items-center justify-center rounded-full border border-white/25 bg-white/10 backdrop-blur sm:size-9">
                  <Image src="/icons/picpeak-white.svg" alt="" width={20} height={20} className="size-4 sm:size-5" />
                </span>
                <span className="text-xl font-semibold tracking-tight sm:text-2xl">Epix Visuals</span>
              </Link>

              <p className="text-pretty text-[13px] leading-[1.55] text-white/75 sm:text-sm sm:leading-relaxed">
                {content.tagline}
              </p>

              <nav aria-label="Footer">
                <ul className="grid grid-cols-3 gap-x-4 gap-y-1 text-[13px] text-white/85 sm:flex sm:flex-wrap sm:gap-x-5 sm:gap-y-2 sm:text-sm">
                  {FOOTER_LINKS.map((link) => (
                    <li key={link.href} className="py-1 sm:py-0">
                      <Link
                        href={link.href}
                        className="transition-colors hover:text-lime-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>

            <div className="flex flex-col gap-4 sm:gap-5 lg:items-end">
              <div className="flex flex-wrap gap-2.5 sm:gap-3">
                <a
                  href="#gallery"
                  className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-lime-300 px-3 text-[13px] font-semibold text-black transition-colors hover:bg-lime-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:h-auto sm:flex-none sm:px-5 sm:py-2.5 sm:text-sm"
                >
                  Start Exploring
                  <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
                </a>
                <a
                  href="mailto:hello@epixvisuals.com"
                  className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/25 bg-white/10 px-3 text-[13px] font-semibold text-white backdrop-blur transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:h-auto sm:flex-none sm:px-5 sm:py-2.5 sm:text-sm"
                >
                  Get in Touch
                  <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
                </a>
              </div>

              <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-start sm:gap-4 lg:items-end lg:gap-5">
                <a
                  href="mailto:hello@epixvisuals.com"
                  className="truncate text-[13px] text-white/80 underline-offset-4 transition-colors hover:text-lime-300 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:text-sm"
                >
                  hello@epixvisuals.com
                </a>

                <ul className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                  {SOCIALS.map(({ href, label, Icon }) => (
                    <li key={label}>
                      <a
                        href={href}
                        aria-label={label}
                        className="inline-flex size-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white/80 backdrop-blur transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:size-10"
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-white/15 pt-4 text-[11px] text-white/60 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:pt-5 sm:text-xs">
            <p>{content.copyright}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 sm:gap-x-6 sm:gap-y-2">
              <Link href="/revisions" className="transition-colors hover:text-lime-300">
                Gallery Policy
              </Link>
              <Link href="/t&c" className="transition-colors hover:text-lime-300">
                Terms &amp; Conditions
              </Link>
              <Link href="/faq" className="transition-colors hover:text-lime-300">
                FAQ
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
