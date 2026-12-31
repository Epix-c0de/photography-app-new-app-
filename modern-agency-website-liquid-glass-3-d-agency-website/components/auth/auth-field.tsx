"use client"

import { useId, useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { cn } from "@/lib/utils"

interface AuthFieldProps {
  label: string
  name: string
  type?: "text" | "email" | "password"
  value: string
  onChange: (value: string) => void
  placeholder?: string
  autoComplete?: string
  hint?: string
  required?: boolean
  autoFocus?: boolean
  minLength?: number
  disabled?: boolean
  labelAction?: React.ReactNode
}

const inputClass =
  "auth-input h-12 w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 text-[15px] text-white placeholder:text-white/25 transition-colors outline-none focus:border-purple-300/50 focus:bg-white/[0.06] focus:ring-2 focus:ring-purple-400/20 disabled:cursor-not-allowed disabled:opacity-50"

export function AuthField({
  label,
  name,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
  hint,
  required,
  autoFocus,
  minLength,
  disabled,
  labelAction,
}: AuthFieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const [revealed, setRevealed] = useState(false)
  const isPassword = type === "password"
  const inputType = isPassword && revealed ? "text" : type

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-white/85">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={inputType}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          autoFocus={autoFocus}
          minLength={minLength}
          disabled={disabled}
          aria-describedby={hint ? hintId : undefined}
          className={cn(inputClass, isPassword && "pr-12")}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            aria-label={revealed ? "Hide password" : "Show password"}
            aria-pressed={revealed}
            className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-white/40 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300/60"
          >
            {revealed ? (
              <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {hint && (
        <p id={hintId} className="text-xs leading-relaxed text-white/40">
          {hint}
        </p>
      )}
    </div>
  )
}
