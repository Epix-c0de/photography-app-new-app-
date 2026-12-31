import { SiteHeader } from "@/components/site-header"
import { Hero } from "@/components/hero"
import { Features } from "@/components/features"
import { GalleryShowcase } from "@/components/gallery-showcase"
import { Pricing } from "@/components/pricing"
import { AppShowcase } from "@/components/app-showcase"
import { Reviews } from "@/components/reviews"
import { AppverseFooter } from "@/components/appverse-footer"
import Script from "next/script"

// ✅ Force static generation for low TTFB
export const dynamic = "force-static"

export default function Page() {
  // Structured data for the Epix Visuals ecosystem
  const pricingStructuredData = {
    "@context": "https://schema.org",
    "@type": "WebPageElement",
    "@id": "https://epixvisuals.com/#pricing",
    name: "The Epix Visuals Ecosystem",
    description:
      "The Epix Visuals Web Platform and the dedicated Epix Visuals Mobile App — gallery management, client proofing and photo delivery in one ecosystem.",
    url: "https://epixvisuals.com/#pricing",
    mainEntity: {
      "@type": "ItemList",
      name: "Epix Visuals experiences",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          item: {
            "@type": "SoftwareApplication",
            name: "Epix Visuals Web Platform",
            applicationCategory: "PhotographyApplication",
            operatingSystem: "Web",
            description:
              "Create events, organise photographs into galleries, collect client selections and deliver photos and videos through branded online galleries.",
          },
        },
        {
          "@type": "ListItem",
          position: 2,
          item: {
            "@type": "MobileApplication",
            name: "Epix Visuals Mobile App",
            applicationCategory: "PhotographyApplication",
            description:
              "A dedicated mobile application that extends the Epix Visuals experience to mobile users — a separate app, not a mobile-responsive website.",
          },
        },
        {
          "@type": "ListItem",
          position: 3,
          item: {
            "@type": "SoftwareApplication",
            name: "Epix Visuals M-Pesa Payments",
            applicationCategory: "PhotographyApplication",
            operatingSystem: "Web",
            description:
              "Pay for gallery storage plans in Kenyan Shillings, collect client booking fees and sell prints with M-Pesa STK Push.",
          },
        },
      ],
    },
  }

  // Structured data for main page
  const pageStructuredData = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": "https://epixvisuals.com/",
    name: "Epix Visuals | Your Photography. Beautifully Delivered.",
    description:
      "From creating event galleries to sharing your finished work, Epix Visuals gives photographers a professional way to deliver photographs and connect with clients.",
    url: "https://epixvisuals.com/",
    mainEntity: {
      "@type": "Organization",
      name: "Epix Visuals",
      url: "https://epixvisuals.com",
    },
    hasPart: [
      {
        "@type": "WebPageElement",
        "@id": "https://epixvisuals.com/#pricing",
        name: "Epix Visuals Ecosystem Section",
        url: "https://epixvisuals.com/#pricing",
      },
    ],
  }

  return (
    <>
      <main className="min-h-[100dvh] text-white">
        <SiteHeader />
        <Hero />
        <Features />
        <GalleryShowcase />
        <Pricing />
        <AppShowcase />
        <Reviews />
        <AppverseFooter />
      </main>

      {/* JSON-LD structured data */}
      <Script
        id="pricing-structured-data"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pricingStructuredData),
        }}
      />

      <Script
        id="page-structured-data"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageStructuredData),
        }}
      />
    </>
  )
}
