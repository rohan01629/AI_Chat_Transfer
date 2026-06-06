import { useCallback, useRef, useState } from "react"

interface DragState {
  startX: number
  startY: number
  originX: number
  originY: number
  panelWidth: number
  panelHeight: number
}

interface UseSidebarDragOptions {
  x: number
  y: number
  setPosition: (x: number, y: number) => void
  onDragEnd?: () => void
}

/** Drag the sidebar by handle — uses window listeners so drag works outside the panel */
export function useSidebarDrag({
  x,
  y,
  setPosition,
  onDragEnd
}: UseSidebarDragOptions) {
  const dragRef = useRef<DragState | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const clampPosition = useCallback(
    (nextX: number, nextY: number, width: number, height: number) => {
      const margin = 8
      const maxX = Math.max(margin, window.innerWidth - width - margin)
      const maxY = Math.max(margin, window.innerHeight - height - margin)
      return {
        x: Math.min(maxX, Math.max(margin, nextX)),
        y: Math.min(maxY, Math.max(margin, nextY))
      }
    },
    []
  )

  const startDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault()
      e.stopPropagation()

      const panel = panelRef.current
      const width = panel?.offsetWidth ?? 280
      const height = panel?.offsetHeight ?? 400

      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        originX: x,
        originY: y,
        panelWidth: width,
        panelHeight: height
      }
      setIsDragging(true)

      const onPointerMove = (ev: PointerEvent) => {
        const state = dragRef.current
        if (!state) return

        const dx = ev.clientX - state.startX
        const dy = ev.clientY - state.startY
        const next = clampPosition(
          state.originX + dx,
          state.originY + dy,
          state.panelWidth,
          state.panelHeight
        )
        setPosition(next.x, next.y)
      }

      const onPointerUp = () => {
        dragRef.current = null
        setIsDragging(false)
        window.removeEventListener("pointermove", onPointerMove)
        window.removeEventListener("pointerup", onPointerUp)
        window.removeEventListener("pointercancel", onPointerUp)
        onDragEnd?.()
      }

      window.addEventListener("pointermove", onPointerMove)
      window.addEventListener("pointerup", onPointerUp)
      window.addEventListener("pointercancel", onPointerUp)
    },
    [x, y, setPosition, clampPosition, onDragEnd]
  )

  return { panelRef, startDrag, isDragging }
}
