import { SiteHeader } from "@/components/site-header";
import { AppverseFooter } from "@/components/appverse-footer";

export default function GalleryPolicyPage() {
  return (
    <>
      <SiteHeader />
      <section className="bg-[#0a0a0a] text-white py-16">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <div className="relative overflow-hidden rounded-3xl border border-neutral-800 bg-[#0f0f0f] p-6 sm:p-10 shadow-xl">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(163,230,53,0.10),transparent_55%)]" />
              <div className="relative space-y-12">
                <header className="space-y-4">
                  <h1 className="text-4xl font-bold tracking-tight text-lime-300">Gallery Policy</h1>
                  <p className="text-neutral-400 text-lg">
                    How galleries, client selections and downloads work inside Epix Visuals, so photographers and their clients always know what to expect.
                  </p>
                </header>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">1. Client Selections & Feedback</h2>
                  <p className="text-neutral-300">
                    Clients can browse their gallery, select favourite images, leave comments, give ratings and share feedback. Every selection is saved to the gallery so the image-selection process stays organised.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">2. Gallery Access & Privacy</h2>
                  <p className="text-neutral-300">
                    Photographers control who sees each gallery:
                  </p>
                  <ul className="list-disc list-inside space-y-2 text-neutral-400">
                    <li>Private gallery access</li>
                    <li>Password protection</li>
                    <li>Shareable gallery links</li>
                    <li>Custom branding on client galleries</li>
                  </ul>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">3. Downloads & Delivery</h2>
                  <p className="text-neutral-300">
                    Photographs and videos are delivered through the gallery. Clients can download individual images or the full gallery in bulk. Optional watermarks and download protection help photographers control how finished work is shared.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">4. Gallery Expiration & Archiving</h2>
                  <p className="text-neutral-300">
                    Galleries can expire and archive automatically, and storage management gives photographers control over how delivered work is kept over time.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">5. Contact Us</h2>
                  <p className="text-neutral-300">
                    For questions regarding this policy, please contact us at:
                  </p>
                  <p className="text-neutral-300">
                    Email: <a href="mailto:hello@epixvisuals.com" className="text-lime-300 underline">hello@epixvisuals.com</a>
                  </p>
                </section>
              </div>
            </div>
          </div>
        </div>
      </section>
      <AppverseFooter />
    </>
  );
}
