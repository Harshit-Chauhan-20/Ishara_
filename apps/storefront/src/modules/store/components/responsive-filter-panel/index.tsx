"use client"

import { clx } from "@modules/common/components/ui"
import { useId, useState } from "react"
import type { ReactNode } from "react"

type ResponsiveFilterPanelProps = {
  children: ReactNode
  className?: string
  panelClassName?: string
}

const ResponsiveFilterPanel = ({
  children,
  className,
  panelClassName,
}: ResponsiveFilterPanelProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()

  return (
    <div className={className}>
      <button
        type="button"
        className="flex min-h-12 w-full items-center justify-between border border-ui-border-base px-4 py-3 text-left text-small-semi text-ui-fg-base small:hidden"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span>{isOpen ? "Hide filters" : "Filter & sort"}</span>
        <span aria-hidden="true">{isOpen ? "-" : "+"}</span>
      </button>
      <div
        id={panelId}
        className={clx("hidden small:flex", isOpen && "!flex", panelClassName)}
      >
        {children}
      </div>
    </div>
  )
}

export default ResponsiveFilterPanel
