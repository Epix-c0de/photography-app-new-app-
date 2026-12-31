import { AlertCircle, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface FormAlertProps {
  tone?: "error" | "success"
  children: React.ReactNode
}

export function FormAlert({ tone = "error", children }: FormAlertProps) {
  const isError = tone === "error"
  const Icon = isError ? AlertCircle : CheckCircle2

  return (
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-relaxed",
        isError
          ? "border-red-400/25 bg-red-500/10 text-red-100"
          : "border-lime-300/25 bg-lime-300/10 text-lime-100",
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
