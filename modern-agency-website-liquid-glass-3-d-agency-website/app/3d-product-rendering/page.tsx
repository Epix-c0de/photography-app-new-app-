import type React from "react"
import type { Metadata } from "next"
import Image from "next/image"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Card, CardContent } from "@/components/ui/card"
import { BeforeAfter } from "./_components/before-after"
import { Camera, Grid2X2, Scissors, Wand2 } from "lucide-react"

export const dynamic = "force-static"

export const metadata: Metadata = {
  title: "Proofing & Delivery | Epix Visuals",
  description:
    "Clients browse, favourite, comment, rate and download their photographs through a private, mobile-optimised Epix Visuals gallery.",
}

const stripImages = [
  "/images/intuitive-1.png",
  "/images/intuitive-2.png",
  "/images/top-rated-1.png",
  "/images/top-rated-2.png",
  "/images/archviz/client-love-1.jpg",
  "/images/archviz/client-love-2.jpg",
]

export default function Page() {
  return (
    <main className="bg-background text-foreground">
      {/* Hero */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-8 pt-10 md:pt-16">
        <div className="flex items-center justify-center">
          <Badge className="rounded-full bg-secondary text-secondary-foreground">Client Proofing</Badge>
        </div>

        <h1 className="mx-auto mt-6 max-w-4xl text-balance text-center text-4xl font-semibold leading-tight md:text-6xl">
          <span className="italic font-normal">A simpler</span> <span className="font-extrabold">way to proof</span>{" "}
          <span className="italic font-normal">and deliver</span> every gallery
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-center text-muted-foreground">
          Clients browse, select favourites, leave comments, give ratings and share feedback — then download their
          finished photographs and videos when you&apos;re ready.
        </p>

        <div className="mt-6 flex justify-center">
          <Button size="lg" className="rounded-lg">
            Explore Proofing
          </Button>
        </div>

        {/* promo badge under CTA */}
        <div className="mt-6 flex justify-center">
          <div className="rounded-full bg-secondary px-4 py-2 text-sm shadow-sm">
            <span className="mr-2">✦</span> Favourites, comments and ratings —{" "}
            <a className="underline" href="#prizes">
              Learn more
            </a>
            <span className="ml-2">✦</span>
          </div>
        </div>

        {/* horizontal image strip */}
        <div className="mt-10 overflow-x-auto pb-2">
          <div className="flex gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="relative h-56 w-80 shrink-0 overflow-hidden rounded-xl">
                <Image
                  src={stripImages[i % stripImages.length]}
                  alt={`Gallery preview ${i + 1}`}
                  fill
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        </div>

        <p className="mt-2 text-center text-xs text-muted-foreground">Every event, every photograph — beautifully presented.</p>
      </section>

      {/* What you'll learn */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16">
        <h2 className="mb-10 text-center text-3xl font-semibold md:text-4xl">Proofing, built in.</h2>
        <div className="grid gap-8 md:grid-cols-4">
          <Feature
            icon={<Camera className="h-5 w-5" />}
            title="Browse & Select"
            desc="Clients browse the full gallery and mark their favourite images as they go."
          />
          <Feature
            icon={<Grid2X2 className="h-5 w-5" />}
            title="Comments & Ratings"
            desc="Leave comments on photographs and give ratings to guide the selection."
          />
          <Feature
            icon={<Scissors className="h-5 w-5" />}
            title="Share Feedback"
            desc="Selections and feedback are communicated back to you clearly, in one place."
          />
          <Feature
            icon={<Wand2 className="h-5 w-5" />}
            title="Download & Deliver"
            desc="Download individual images or the full gallery in bulk, with optional watermarks and download protection."
          />
        </div>
      </section>

      {/* Why this course */}
      <section className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-10 px-4 py-10 md:grid-cols-2 md:py-16">
        <div className="relative overflow-hidden rounded-2xl">
          <Image
            src="/images/top-rated-2.png"
            alt="Client gallery preview"
            width={1100}
            height={800}
            className="h-auto w-full object-cover"
          />
        </div>
        <div>
          <h3 className="text-3xl font-semibold md:text-4xl">Why clients love it.</h3>
          <ul className="mt-6 space-y-5 text-muted-foreground">
            <li>
              <strong className="text-foreground">For Every Event</strong>
              <br />
              Weddings, graduations, corporate events, birthdays and portrait sessions — each event has its own gallery
              and sharing experience.
            </li>
            <li>
              <strong className="text-foreground">Simple to Use</strong>
              <br />
              No confusing steps — clients browse, favourite, comment and download from a mobile-optimised gallery.
            </li>
            <li>
              <strong className="text-foreground">Private by Design</strong>
              <br />
              Password protection, gallery expiration and automatic archiving keep every client&apos;s photographs
              under control.
            </li>
            <li>
              <strong className="text-foreground">Photos &amp; Videos</strong>
              <br />
              Deliver photographs and videos through a beautiful, organised gallery presentation.
            </li>
          </ul>
        </div>
      </section>

      {/* Event experience with before/after */}
      <section className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-4 py-16 md:grid-cols-2">
        <div>
          <Badge className="rounded-full bg-secondary text-secondary-foreground">Event Experience</Badge>
          <h3 className="mt-4 text-3xl font-semibold leading-tight md:text-4xl">
            Live slideshows and optional guest uploads
          </h3>
          <p className="mt-2 text-sm font-medium text-primary">Event-specific photo collections</p>
          <p className="mt-4 text-muted-foreground">
            Epix Visuals supports event-oriented experiences: live slideshow presentations, optional guest photo uploads,
            shareable event galleries and event-specific photo collections.
          </p>
        </div>
        <BeforeAfter
          beforeSrc="/images/intuitive-1.png"
          afterSrc="/images/intuitive-2.png"
          alt="Event gallery before and after preview"
          className="mx-auto w-full max-w-xl"
        />
      </section>

      {/* Delivered in Epix Visuals gallery */}
      <section className="mx-auto w-full max-w-6xl px-4 py-12">
        <h3 className="text-center text-3xl font-semibold md:text-4xl">Delivered in Epix Visuals.</h3>
        <p className="mx-auto mt-2 max-w-2xl text-center text-muted-foreground">
          Ask clients to pick favourites, leave comments and share their selection — then download finished images and
          videos in one organised gallery.
        </p>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {[
            { src: "/images/archviz/client-love-1.jpg", alt: "Delivered wedding gallery preview" },
            { src: "/images/archviz/client-love-2.jpg", alt: "Delivered event gallery preview" },
          ].map((img) => (
            <div key={img.src} className="relative overflow-hidden rounded-2xl">
              <Image
                src={img.src}
                alt={img.alt}
                width={1200}
                height={900}
                className="h-auto w-full object-cover"
              />
            </div>
          ))}
        </div>
      </section>

      {/* CTA banner with soft gradient */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16">
        <div className="rounded-2xl bg-secondary/70 px-6 py-10 text-center">
          <h3 className="text-2xl font-semibold md:text-3xl">Ready to deliver your next event beautifully?</h3>
          <div className="mt-6 flex justify-center">
            <Button size="lg" className="rounded-lg">
              Explore Epix Visuals
            </Button>
          </div>
          <div id="prizes" className="mt-6 inline-flex items-center rounded-full bg-secondary px-3 py-1 text-sm">
            ✦ Favourites · Comments · Ratings ✦
          </div>
        </div>
      </section>

      {/* Proofing cards */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-12">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            { title: "Favourites", image: "/images/top-rated-1.png" },
            { title: "Comments & Ratings", image: "/images/top-rated-2.png" },
            { title: "Photo Selections", image: "/images/intuitive-1.png" },
          ].map((item) => (
            <Card key={item.title} className="rounded-2xl">
              <CardContent className="p-6">
                <div className="relative mx-auto h-40 w-40 overflow-hidden rounded-xl">
                  <Image src={item.image} alt={item.title} fill className="object-cover" />
                </div>
                <p className="mt-4 text-center font-medium">{item.title}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16">
        <div className="rounded-2xl bg-secondary p-6 md:p-10">
          <h3 className="mb-6 text-center text-3xl font-semibold md:text-4xl">FAQ</h3>
          <div className="mx-auto max-w-3xl">
            <Accordion type="single" collapsible className="w-full">
              <AccordionItem value="q1">
                <AccordionTrigger>Who is Epix Visuals proofing for?</AccordionTrigger>
                <AccordionContent>
                  Professional photographers and event organizers who want a more organised way to collect client
                  selections and feedback.
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="q2">
                <AccordionTrigger>Can clients comment on individual photos?</AccordionTrigger>
                <AccordionContent>
                  Yes. Clients can leave comments, give ratings and share their feedback on the photographs you deliver.
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="q3">
                <AccordionTrigger>Is proofing available on mobile?</AccordionTrigger>
                <AccordionContent>
                  Galleries are mobile-optimised, so clients can browse, select and download from their phone. The
                  dedicated Epix Visuals Mobile App is a separate application that extends the Epix Visuals experience to mobile
                  users.
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>
      </section>
    </main>
  )
}

function Feature({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode
  title: string
  desc: string
}) {
  return (
    <div className="flex gap-4">
      <div className="mt-1 flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-foreground/80">
        {icon}
      </div>
      <div>
        <h4 className="font-semibold">{title}</h4>
        <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
      </div>
    </div>
  )
}
