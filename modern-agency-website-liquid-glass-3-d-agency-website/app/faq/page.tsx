import { SiteHeader } from "@/components/site-header"
import { AppverseFooter } from "@/components/appverse-footer"

export default function FAQPage() {
  return (
    <>
      <SiteHeader />
      <section className="bg-[#0a0a0a] text-white py-16">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <div className="relative overflow-hidden rounded-3xl liquid-glass p-6 sm:p-10 shadow-xl">
              <div className="relative space-y-12">
                <header className="space-y-4">
                  <h1 className="text-4xl font-bold tracking-tight text-lime-300">Frequently Asked Questions</h1>
                  <p className="text-neutral-400 text-lg">
                    Answers to common questions photographers and event organizers ask about Epix Visuals.
                  </p>
                </header>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">1. What is Epix Visuals?</h2>
                  <p className="text-neutral-300">
                    Epix Visuals is a photography gallery and photo-delivery platform for professional photographers
                    and event organizers. It simplifies how you organize, present, share and deliver photographs to
                    clients — with galleries, client proofing and M-Pesa payments in one place.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">
                    2. Which events can I create galleries for?
                  </h2>
                  <p className="text-neutral-300">
                    Any assignment — weddings, traditional ceremonies, graduations, corporate events, birthdays, portrait
                    sessions, fashion, commercial and lifestyle photography. Each event gets its own gallery and sharing
                    experience.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">3. How do clients access their gallery?</h2>
                  <p className="text-neutral-300">
                    You share a gallery link with your client. Galleries can be private, password protected,
                    mobile-optimised, and set to expire or archive automatically.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">
                    4. Can clients choose their favourite photographs?
                  </h2>
                  <p className="text-neutral-300">
                    Yes. Clients can browse the gallery, select favourites, leave comments, give ratings and share
                    feedback — so the image-selection process stays organised in one place.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">5. Can I deliver photographs and videos?</h2>
                  <p className="text-neutral-300">
                    Yes. Epix Visuals supports photo and video delivery, with individual image downloads, bulk gallery
                    downloads, optional watermarks and download protection.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">6. What is the event experience?</h2>
                  <p className="text-neutral-300">
                    Epix Visuals also supports event-oriented experiences: live slideshow presentations, optional guest photo
                    uploads, shareable event galleries and event-specific photo collections.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">7. Is there a dedicated Epix Visuals mobile app?</h2>
                  <p className="text-neutral-300">
                    Yes. The Epix Visuals Mobile App is a separate, dedicated application that extends the Epix Visuals experience
                    to mobile users. It is not simply a mobile-responsive version of the website, and it does not replace
                    the web platform — it&apos;s another way to experience the Epix Visuals ecosystem.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">8. How much does Epix Visuals cost?</h2>
                  <p className="text-neutral-300">
                    Plans are billed in Kenyan Shillings and priced by storage: Starter (10 GB) from KES 950 a month,
                    Studio (100 GB) from KES 3,450 a month and Pro Studio (500 GB) from KES 9,500 a month. Pay yearly
                    and two months are free. Every plan includes unlimited galleries and client proofing, and extra
                    storage starts at KES 150 per 10 GB a month.
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">9. Can I brand my client galleries?</h2>
                  <p className="text-neutral-300">
                    Yes. Galleries can carry your own custom branding alongside shareable links, optional watermarks and
                    download protection — so every delivery feels like your studio. See the{" "}
                    <a href="/#pricing" className="text-lime-300 underline">
                      two Epix Visuals experiences
                    </a>
                    .
                  </p>
                </section>

                <section className="space-y-3">
                  <h2 className="text-2xl font-semibold text-white">10. How do M-Pesa payments work?</h2>
                  <p className="text-neutral-300">
                    Epix Visuals uses M-Pesa STK Push. Enter your Safaricom number at checkout and a payment prompt
                    appears on your phone — approve it with your M-Pesa PIN and the payment confirms in seconds. The
                    same flow covers gallery plans, client booking fees and print shop orders. Epix Visuals never sees
                    your PIN. To get started,{" "}
                    <a href="/#pricing" className="text-lime-300 underline">
                      pick a plan
                    </a>{" "}
                    and pay from your phone.
                  </p>
                </section>
              </div>
            </div>
          </div>
        </div>
      </section>
      <AppverseFooter />
    </>
  )
}
