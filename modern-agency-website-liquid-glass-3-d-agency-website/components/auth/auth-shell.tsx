import Image from "next/image"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { AuthGallery } from "@/components/auth/auth-gallery"

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col text-white">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-6xl flex-1 flex-col px-4 pb-5 pt-4 sm:px-6 lg:px-8 lg:py-8">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-full py-1 pr-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300/60"
          >
            <Image
              src="/icons/picpeak-white.svg"
              alt=""
              aria-hidden="true"
              width={22}
              height={22}
              className="h-[22px] w-[22px]"
            />
            <span className="text-[15px] font-semibold tracking-wide">Epix Visuals</span>
          </Link>
          <Link
            href="/"
            className="group inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300/60"
          >
            <ArrowLeft
              className="h-4 w-4 transition-transform group-hover:-translate-x-0.5"
              aria-hidden="true"
            />
            Back to site
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center py-4 lg:py-8">
          <div className="w-full overflow-hidden rounded-[1.75rem] border border-white/10 bg-black/55 shadow-[0_30px_80px_-24px_rgba(0,0,0,0.9)] backdrop-blur-2xl lg:grid lg:grid-cols-[1.02fr_1fr] lg:rounded-[2rem]">
            {/* Photography panel: film still on mobile, full editorial panel on desktop */}
            <aside className="relative h-24 overflow-hidden sm:h-36 lg:h-auto lg:min-h-[620px]">
              <AuthGallery />

              <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 p-4 lg:hidden">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-300" aria-hidden="true" />
                <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-white/80">
                  Epix Visuals Studio
                </p>
              </div>

              <div className="absolute inset-0 hidden flex-col justify-end p-10 lg:flex xl:p-12">
                <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-lime-300">
                  Epix Visuals Studio
                </p>
                <h2 className="mt-4 max-w-sm text-balance text-[2rem] font-semibold leading-[1.12] tracking-tight xl:text-4xl">
                  Every gallery, delivered the way you shot it.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
                  Manage events, proofing links and client downloads from one quiet,
                  focused workspace.
                </p>
                <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/50">
                  <span className="flex items-center gap-2">
                    <span className="h-1 w-1 rounded-full bg-lime-300" aria-hidden="true" />
                    Private client galleries
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="h-1 w-1 rounded-full bg-white/30" aria-hidden="true" />
                    Proofing &amp; selections
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="h-1 w-1 rounded-full bg-white/30" aria-hidden="true" />
                    Full-resolution delivery
                  </span>
                </div>
              </div>
            </aside>

            <section className="px-5 pb-7 pt-6 sm:px-10 sm:pb-10 sm:pt-9 lg:px-12 lg:py-14">
              {children}
            </section>
          </div>
        </main>

        <p className="text-center text-[11px] text-white/35">
          © {new Date().getFullYear()} Epix Visuals ·{" "}
          <Link href="/faq" className="transition-colors hover:text-white/70">
            Help
          </Link>
        </p>
      </div>
    </div>
  )
}
