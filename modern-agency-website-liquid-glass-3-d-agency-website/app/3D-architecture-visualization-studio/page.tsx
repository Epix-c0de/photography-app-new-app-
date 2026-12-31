import { SiteHeaderArchviz } from "./_components/site-header-archviz"
import { HeroArchviz } from "./_components/hero-archviz"
import { FeaturesArchviz } from "./_components/features-archviz"
import { LogoMarqueeArchviz } from "./_components/logo-marquee-archviz"
import { PricingArchviz } from "./_components/pricing-archviz"
import { FooterArchviz } from "./_components/footer-archviz"
import Script from "next/script"

export const dynamic = "force-static"

export const metadata = {
  title: "Client Galleries | Private, Branded Photo Galleries by Epix Visuals",
  description:
    "Epix Visuals client galleries give photographers private, password-protected, branded ways to share and deliver photographs — from Kenyan weddings to corporate events.",
  alternates: {
    canonical: "https://epixvisuals.com/3D-architecture-visualization-studio",
  },
  openGraph: {
    title: "Client Galleries | Private, Branded Photo Galleries by Epix Visuals",
    description:
      "Epix Visuals client galleries give photographers private, password-protected, branded ways to share and deliver photographs — from Kenyan weddings to corporate events.",
    url: "https://epixvisuals.com/3D-architecture-visualization-studio",
    type: "website",
  },
}

export default function Page() {
  const pageStructuredData = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": "https://epixvisuals.com/3D-architecture-visualization-studio",
    name: "Client Galleries | Private, Branded Photo Galleries by Epix Visuals",
    description:
      "Epix Visuals client galleries give photographers private, password-protected, branded ways to share and deliver photographs — from Kenyan weddings to corporate events.",
    url: "https://epixvisuals.com/3D-architecture-visualization-studio",
  }

  return (
    <>
      <main className="min-h-[100dvh] text-white">
        <SiteHeaderArchviz />
        <HeroArchviz />
        <FeaturesArchviz />
        <LogoMarqueeArchviz />
        <PricingArchviz />
        <FooterArchviz />
      </main>

      <Script
        id="archviz-structured-data"
        type="application/ld+json"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageStructuredData),
        }}
      />
    </>
  )
}
