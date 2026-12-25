"use client"

import { useEffect, useRef, useState } from "react"
import { Clock } from "lucide-react"

interface ExamCountdownProps {
  /** End of the exam, in this device's time (ms). */
  endsAt: number
  onTimeUp: () => void
}

const pad = (n: number) => String(n).padStart(2, "0")

/** Time left in a mock exam. Calls `onTimeUp` once when it reaches zero. */
export function ExamCountdown({ endsAt, onTimeUp }: ExamCountdownProps) {
  const secondsLeft = () => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
  const [left, setLeft] = useState(secondsLeft)
  const timeUp = useRef(onTimeUp)
  timeUp.current = onTimeUp

  useEffect(() => {
    const tick = () => {
      const next = secondsLeft()
      setLeft(next)
      if (next === 0) {
        window.clearInterval(timer)
        timeUp.current()
      }
    }
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [endsAt])

  const hours = Math.floor(left / 3600)
  const label = `${hours > 0 ? `${hours}:` : ""}${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`

  return (
    <span
      role="timer"
      aria-label="Time left"
      data-testid="exam-countdown"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-semibold tabular-nums ${
        left <= 300
          ? "border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300"
          : "border-border/50 text-foreground/80 dark:border-gray-600 dark:text-gray-200"
      }`}
    >
      <Clock className="h-4 w-4" aria-hidden />
      {label}
    </span>
  )
}
