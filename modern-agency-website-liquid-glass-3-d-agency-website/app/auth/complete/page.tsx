import type { Metadata } from "next"
import { AuthCompleteClient } from "./complete-client"

export const metadata: Metadata = {
  title: "Opening your studio | Epix Visuals",
  description: "Finish signing in to your Epix Visuals studio dashboard.",
}

export default function AuthCompletePage() {
  return <AuthCompleteClient />
}
