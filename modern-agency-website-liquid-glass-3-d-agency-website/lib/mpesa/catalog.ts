export type PlanKey = "starter" | "studio" | "pro"
export type BillingCycle = "monthly" | "yearly"

export type GalleryPlan = {
  key: PlanKey
  name: string
  storageGb: number
  monthlyKes: number
  yearlyKes: number
  badge: string
  tagline: string
  image: string
  imageAlt: string
  features: string[]
  cta: string
  featured?: boolean
}

export const GALLERY_PLANS: GalleryPlan[] = [
  {
    key: "starter",
    name: "Starter",
    storageGb: 10,
    monthlyKes: 950,
    yearlyKes: 9500,
    badge: "For new studios",
    tagline: "Your first paid galleries, storage sorted.",
    image: "/media/studio-shoot.jpg",
    imageAlt: "A photographer framing a seated model during a studio session",
    features: [
      "10 GB photo & video storage",
      "Unlimited galleries & client links",
      "Client proofing — favourites, comments & ratings",
      "Full-resolution downloads & bulk zip",
      "Portfolio page on epixvisuals.com",
      "Email support",
    ],
    cta: "Choose Starter",
  },
  {
    key: "studio",
    name: "Studio",
    storageGb: 100,
    monthlyKes: 3450,
    yearlyKes: 34500,
    badge: "Most popular",
    tagline: "Your own domain, your brand, paid by M-Pesa.",
    image: "/media/game-day.jpg",
    imageAlt: "A sports photographer crouching on the sideline with a telephoto lens",
    features: [
      "Everything in Starter",
      "100 GB storage",
      "Your own domain & full studio branding",
      "Watermarks & download protection",
      "Client booking fees via M-Pesa STK Push",
      "Slideshows & automated delivery emails",
      "3 team seats · priority support",
    ],
    cta: "Choose Studio",
    featured: true,
  },
  {
    key: "pro",
    name: "Pro Studio",
    storageGb: 500,
    monthlyKes: 9500,
    yearlyKes: 95000,
    badge: "For print & teams",
    tagline: "Print shop, deeper insights, more room.",
    image: "/media/on-assignment.jpg",
    imageAlt: "A photographer on assignment with a telephoto lens resting on her shoulder",
    features: [
      "Everything in Studio",
      "500 GB storage",
      "Print shop checkout via M-Pesa STK Push",
      "Sales, storage & gallery analytics",
      "10 team seats",
      "Custom storage add-ons",
      "Dedicated onboarding",
    ],
    cta: "Choose Pro Studio",
  },
]

export const PLAN_KEYS = GALLERY_PLANS.map((plan) => plan.key)

export const EXTRA_STORAGE = {
  gb: 10,
  kesPerMonth: 150,
}

export type PrintProduct = {
  id: string
  name: string
  detail: string
  priceKes: number
  maxQty: number
}

export const PRINT_PRODUCTS: PrintProduct[] = [
  {
    id: "print-4x6",
    name: "4×6″ lustre print",
    detail: "Classic lab print, ready in 2 days",
    priceKes: 80,
    maxQty: 30,
  },
  {
    id: "print-a4",
    name: "A4 lustre print",
    detail: "Everyday wall size, archival paper",
    priceKes: 350,
    maxQty: 20,
  },
  {
    id: "print-a3",
    name: "A3 lustre print",
    detail: "Statement size for frames & albums",
    priceKes: 750,
    maxQty: 10,
  },
  {
    id: "print-a3-frame",
    name: "A3 framed print",
    detail: "Black gallery frame with mount",
    priceKes: 2800,
    maxQty: 5,
  },
]

export const MAX_PRINT_ITEMS = 20

export const BOOKING_FEE_MIN_KES = 100
export const BOOKING_FEE_MAX_KES = 150000

export const ACCOUNT_REFERENCES = {
  gallery: "EPIX GAL",
  booking: "EPIX BOOK",
  print: "EPIX PRINT",
} as const

export const TRANSACTION_DESCS = {
  gallery: "Epix gallery",
  booking: "Epix booking",
  print: "Epix prints",
} as const

export function getPlan(key: string): GalleryPlan | undefined {
  return GALLERY_PLANS.find((plan) => plan.key === key)
}

export function planAmount(plan: GalleryPlan, cycle: BillingCycle): number {
  return cycle === "yearly" ? plan.yearlyKes : plan.monthlyKes
}

export function getPrintProduct(id: string): PrintProduct | undefined {
  return PRINT_PRODUCTS.find((product) => product.id === id)
}

export function formatKes(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString("en-KE")}`
}
