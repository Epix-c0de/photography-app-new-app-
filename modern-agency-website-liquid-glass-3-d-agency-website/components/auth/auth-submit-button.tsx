"use client"

import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface AuthSubmitButtonProps extends React.ComponentProps<"button"> {
  loading?: boolean
  loadingText?: string
}

export function AuthSubmitButton({
  loading,
  loadingText = "Please wait...",
  className,
  children,
  disabled,
  ...props
}: AuthSubmitButtonProps) {
  return (
    <button
      {...props}
      disabled={loading || disabled}
      className={cn(
        "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-5 text-[15px] font-semibold text-black transition-all hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300/70 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:cursor-not-allowed disabled:opacity-60 active:scale-[0.99]",
        className,
      )}
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          {loadingText}
        </>
      ) : (
        children
      )}
    </button>
  )
}
