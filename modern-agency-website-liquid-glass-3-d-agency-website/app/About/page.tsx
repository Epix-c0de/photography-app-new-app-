import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { ArrowDown, ArrowUpRight, Check, Download, Images, Lock, MessageSquareHeart, Presentation, Smartphone } from "lucide-react"
import { SiteHeader } from "@/components/site-header"
import { AppverseFooter } from "@/components/appverse-footer"

export const metadata: Metadata = {
  title: "About Epix Visuals | The Platform Behind Every Gallery",
  description:
    "Epix Visuals is a photography gallery, proofing and photo-delivery platform for professional photographers and event organizers — with M-Pesa payments built in.",
  openGraph: {
    title: "About Epix Visuals | The Platform Behind Every Gallery",
    description:
      "Events, client galleries, proofing, photo delivery and M-Pesa payments — one platform for photographers and event organizers.",
    type: "website",
  },
}

const CAPABILITIES = [
  {
    icon: Images,
    title: "Event & Gallery Management",
    desc: "Create events and organise photographs into their own galleries — from weddings to corporate assignments.",
  },
  {
    icon: Lock,
    title: "Professional Client Galleries",
    desc: "Private, password-protected and branded galleries with shareable links, mobile-optimised viewing and expiration.",
  },
  {
    icon: MessageSquareHeart,
    title: "Client Proofing",
    desc: "Clients browse, favourite, comment, rate and share their selections, so feedback stays in one place.",
  },
  {
    icon: Download,
    title: "Photo & Video Delivery",
    desc: "Deliver photographs and videos with individual or bulk downloads, optional watermarks and download protection.",
  },
  {
    icon: Presentation,
    title: "Event Experience",
    desc: "Live slideshows, optional guest uploads and shareable event galleries for the day itself.",
  },
  {
    icon: Smartphone,
    title: "M-Pesa Payments",
    desc: "Pay for your storage plan, collect client booking fees and sell prints with M-Pesa STK Push — approved on the phone with a PIN.",
  },
]

const schemaData = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Epix Visuals",
  url: "https://epixvisuals.com",
  logo: "https://epixvisuals.com/icons/picpeak-white.svg",
  description:
    "Epix Visuals is a photography gallery, proofing and photo-delivery platform for professional photographers and event organizers, with M-Pesa payments built in.",
  areaServed: [{ "@type": "Country", name: "Kenya" }],
}

export default function AboutPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schemaData),
        }}
      />

      <main className="relative text-white">
        <SiteHeader />

        <section aria-labelledby="about-heading" className="relative pt-4 pb-10 sm:pt-8 sm:pb-14">
          <div className="container mx-auto px-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.25em] text-lime-300/80">About Epix Visuals</p>
            <h1
              id="about-heading"
              className="mt-3 max-w-3xl text-balance text-[38px] font-extrabold uppercase leading-[0.95] tracking-[-0.04em] text-white sm:text-6xl lg:text-7xl"
            >
              Made for the people <span className="text-lime-300">behind the lens.</span>
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-[15px] leading-relaxed text-neutral-300 sm:text-base">
              A photography gallery, proofing and photo-delivery platform built for photographers and event
              organizers — with M-Pesa payments baked in.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5 sm:mt-8 sm:gap-3">
              <Link
                href="/#pricing"
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-lime-300 px-6 text-sm font-semibold text-black transition-colors hover:bg-lime-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:h-12 sm:px-7 sm:text-[15px]"
              >
                Explore the Platform
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
              <a
                href="mailto:hello@epixvisuals.com"
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-6 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:h-12 sm:px-7 sm:text-[15px]"
              >
                Get in Touch
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        <section aria-label="Epix Visuals in the field" className="relative">
          <div className="container mx-auto px-4">
            <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1.05fr_0.95fr] lg:gap-5">
              <figure className="relative aspect-[4/5] overflow-hidden rounded-[28px] border border-white/10 sm:aspect-[5/4] lg:aspect-auto lg:min-h-[600px]">
                <Image
                  src="/media/on-assignment.jpg"
                  alt="A smiling photographer resting a large telephoto lens on her shoulder after a shoot"
                  fill
                  sizes="(min-width: 1024px) 640px, 100vw"
                  className="object-cover object-[50%_30%]"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/10" />
                <figcaption className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
                  <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-lime-300">On assignment</p>
                  <p className="mt-2 text-balance text-2xl font-extrabold uppercase leading-none tracking-[-0.03em] text-white sm:max-w-md sm:text-3xl lg:text-4xl">
                    Every frame deserves a <span className="text-lime-300">beautiful delivery.</span>
                  </p>
                </figcaption>
              </figure>

              <div className="liquid-glass flex flex-col justify-center gap-6 rounded-[28px] p-6 sm:p-8 lg:p-10">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.25em] text-lime-300/80">
                    Built in Kenya · M-Pesa ready
                  </p>
                  <h2 className="mt-3 text-balance text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                    Your photographs. Your brand. <span className="text-lime-300">Zero friction.</span>
                  </h2>
                  <p className="mt-4 text-pretty text-[15px] leading-relaxed text-neutral-300 sm:text-base">
                    Epix Visuals runs in the cloud with storage plans billed in Kenyan Shillings. Pay for your plan,
                    collect booking fees and sell prints over M-Pesa STK Push — approved with a PIN on the phone,
                    confirmed in seconds.
                  </p>
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {["M-Pesa STK Push", "Client proofing", "Print shop", "Custom branding"].map(
                      (item) => (
                        <li
                          key={item}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-neutral-200"
                        >
                          <Check className="size-3.5 text-lime-300" aria-hidden="true" />
                          {item}
                        </li>
                      ),
                    )}
                  </ul>
                </div>
                <Link
                  href="#capabilities"
                  className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-lime-300 transition-colors hover:text-lime-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300"
                >
                  See what&apos;s inside
                  <ArrowDown className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section id="capabilities" aria-labelledby="capabilities-heading" className="relative scroll-mt-24 py-14 sm:py-20">
          <div className="container mx-auto px-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.25em] text-lime-300/80">What&apos;s inside</p>
            <h2
              id="capabilities-heading"
              className="mt-3 max-w-2xl text-balance text-4xl font-extrabold tracking-tight text-white sm:text-5xl"
            >
              One place for events, clients and <span className="text-lime-300">deliveries.</span>
            </h2>
            <p className="mt-4 max-w-xl text-pretty text-base leading-relaxed text-neutral-300">
              Six pieces that work together — from organising a shoot to handing over the finished gallery.
            </p>

            <ul className="mt-8 grid gap-3 sm:mt-10 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
                <li key={title} className="liquid-glass flex flex-col gap-3 rounded-3xl p-5 sm:p-6">
                  <span className="inline-flex size-10 items-center justify-center rounded-2xl border border-lime-300/25 bg-lime-300/10 text-lime-300">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight text-white">{title}</h3>
                  <p className="text-sm leading-relaxed text-neutral-300">{desc}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="about-cta-heading" className="relative pb-16 sm:pb-24">
          <div className="container mx-auto px-4">
            <div className="relative overflow-hidden rounded-[28px] border border-white/10">
              <Image
                src="/media/editing-desk.jpg"
                alt=""
                aria-hidden="true"
                fill
                sizes="(min-width: 1280px) 1216px, 100vw"
                className="object-cover object-[50%_35%]"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/80 to-black/50" />
              <div className="relative flex flex-col gap-4 p-6 sm:gap-5 sm:p-10 lg:max-w-2xl lg:p-12">
                <p className="text-[11px] font-medium uppercase tracking-[0.25em] text-lime-300/80">Get started</p>
                <h2
                  id="about-cta-heading"
                  className="text-balance text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl"
                >
                  Ready to deliver your photography <span className="text-lime-300">beautifully?</span>
                </h2>
                <p className="max-w-lg text-pretty text-[15px] leading-relaxed text-neutral-300">
                  From Kenyan weddings to corporate events, Epix Visuals helps you share and deliver finished memories.
                </p>
                <div className="mt-1 flex flex-wrap gap-2.5 sm:gap-3">
                  <Link
                    href="/#pricing"
                    className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-lime-300 px-6 text-sm font-semibold text-black transition-colors hover:bg-lime-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:h-12 sm:px-7 sm:text-[15px]"
                  >
                    Explore the Platform
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                  <a
                    href="mailto:hello@epixvisuals.com"
                    className="inline-flex h-11 items-center justify-center rounded-full border border-white/20 bg-white/5 px-6 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-300 sm:h-12 sm:px-7 sm:text-[15px]"
                  >
                    hello@epixvisuals.com
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <AppverseFooter />
      </main>
    </>
  )
}
