import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import type {
  WhiteboardCursor,
  WhiteboardEvent,
  WhiteboardPoint,
  WhiteboardShape,
} from '../../types/whiteboard'

export type WhiteboardTool = 'SELECT' | 'PAN' | 'PENCIL' | 'ERASER' | 'RECTANGLE' | 'ELLIPSE' | 'LINE' | 'ARROW' | 'TEXT'

interface WhiteboardCanvasProps {
  color: string
  fillColor: string
  strokeWidth: number
  fontSize: number
  tool: WhiteboardTool
  shapes: WhiteboardShape[]
  cursors: WhiteboardCursor[]
  onLocalEvent: (event: WhiteboardEvent) => void
  onPreviewShape: (shape: WhiteboardShape) => void
  onCursorMove: (point: WhiteboardPoint) => void
  authorId: string
  authorName: string
  onCanvasReady: (canvas: HTMLCanvasElement | null) => void
  showGrid?: boolean
}

interface TextDraft {
  point: WhiteboardPoint
  text: string
}

interface Viewport {
  x: number
  y: number
  scale: number
}

interface DragState {
  kind: 'PAN' | 'SHAPE'
  start: WhiteboardPoint
  viewport?: Viewport
  shape?: WhiteboardShape
  shapeId?: string
}

const drawingCursor = 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'16\' height=\'16\' viewBox=\'0 0 16 16\'%3E%3Ccircle cx=\'8\' cy=\'8\' r=\'5\' fill=\'%235B5FC7\' stroke=\'white\' stroke-width=\'2\'/%3E%3C/svg%3E") 8 8, crosshair'

function drawShape(context: CanvasRenderingContext2D, shape: WhiteboardShape) {
  const points = shape.points
  if (shape.type === 'TEXT') {
    if (points[0] && shape.text) {
      context.fillStyle = shape.strokeColor
      context.font = `${shape.fontSize || 20}px sans-serif`
      context.textBaseline = 'top'
      shape.text.split('\n').forEach((line, index) => {
        context.fillText(line, points[0].x, points[0].y + index * (shape.fontSize || 20) * 1.25)
      })
    }
    return
  }
  if (!points.length) return

  context.strokeStyle = shape.strokeColor
  context.fillStyle = shape.fillColor && shape.fillColor !== 'transparent'
    ? shape.fillColor
    : 'transparent'
  context.lineWidth = shape.strokeWidth
  context.lineCap = 'round'
  context.lineJoin = 'round'
  if (shape.type === 'FREEHAND') {
    context.beginPath()
    context.moveTo(points[0].x, points[0].y)
    if (points.length === 1) {
      context.arc(points[0].x, points[0].y, shape.strokeWidth / 2, 0, Math.PI * 2)
      context.fillStyle = shape.strokeColor
      context.fill()
      return
    }
    for (let index = 1; index < points.length - 1; index += 1) {
      const current = points[index]
      const next = points[index + 1]
      context.quadraticCurveTo(current.x, current.y, (current.x + next.x) / 2, (current.y + next.y) / 2)
    }
    const lastPoint = points[points.length - 1]
    context.lineTo(lastPoint.x, lastPoint.y)
  } else if (shape.type === 'RECTANGLE' || shape.type === 'CIRCLE') {
    context.beginPath()
    const start = points[0]
    const end = points[points.length - 1]
    const left = Math.min(start.x, end.x)
    const top = Math.min(start.y, end.y)
    const width = Math.abs(end.x - start.x)
    const height = Math.abs(end.y - start.y)
    if (shape.type === 'RECTANGLE') context.rect(left, top, width, height)
    else context.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2)
    if (shape.fillColor && shape.fillColor !== 'transparent') context.fill()
  } else {
    context.beginPath()
    context.moveTo(points[0].x, points[0].y)
    const start = points[0]
    const end = points[points.length - 1]
    context.lineTo(end.x, end.y)
    if (shape.type === 'ARROW') {
      const angle = Math.atan2(end.y - start.y, end.x - start.x)
      const headLength = Math.max(10, shape.strokeWidth * 3)
      context.moveTo(end.x, end.y)
      context.lineTo(end.x - headLength * Math.cos(angle - Math.PI / 6), end.y - headLength * Math.sin(angle - Math.PI / 6))
      context.moveTo(end.x, end.y)
      context.lineTo(end.x - headLength * Math.cos(angle + Math.PI / 6), end.y - headLength * Math.sin(angle + Math.PI / 6))
    }
  }
  context.stroke()
}

function pointFromEvent(
  event: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement },
  viewport: Viewport,
  cachedBounds?: DOMRect | null
): WhiteboardPoint {
  const bounds = cachedBounds ?? event.currentTarget.getBoundingClientRect()
  return {
    x: (event.clientX - bounds.left - viewport.x) / viewport.scale,
    y: (event.clientY - bounds.top - viewport.y) / viewport.scale,
  }
}

function shapeTypeForTool(tool: WhiteboardTool): WhiteboardShape['type'] {
  switch (tool) {
    case 'PENCIL': return 'FREEHAND'
    case 'RECTANGLE': return 'RECTANGLE'
    case 'ELLIPSE': return 'CIRCLE'
    case 'LINE': return 'LINE'
    case 'ARROW': return 'ARROW'
    case 'ERASER':
    case 'SELECT':
    case 'PAN':
    case 'TEXT':
      throw new Error(`Tool ${tool} does not create a drag shape`)
  }
}

function shapeBounds(shape: WhiteboardShape, context?: CanvasRenderingContext2D) {
  if (shape.type === 'TEXT' && shape.text) {
    const fontSize = shape.fontSize || 20
    if (context) context.font = `${fontSize}px sans-serif`
    const lines = shape.text.split('\n')
    const width = context
      ? Math.max(...lines.map((line) => context.measureText(line).width))
      : Math.max(...lines.map((line) => line.length * fontSize * 0.65))
    return {
      left: shape.points[0].x,
      top: shape.points[0].y,
      right: shape.points[0].x + width,
      bottom: shape.points[0].y + lines.length * fontSize * 1.25,
    }
  }
  const xs = shape.points.map((point) => point.x)
  const ys = shape.points.map((point) => point.y)
  if (!xs.length || !ys.length) return null
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  }
}

function hitTest(shape: WhiteboardShape, point: WhiteboardPoint, context?: CanvasRenderingContext2D) {
  const bounds = shapeBounds(shape, context)
  if (!bounds) return false
  const padding = Math.max(6, shape.strokeWidth)
  return point.x >= bounds.left - padding
    && point.x <= bounds.right + padding
    && point.y >= bounds.top - padding
    && point.y <= bounds.bottom + padding
}

function translateShape(shape: WhiteboardShape, deltaX: number, deltaY: number): WhiteboardShape {
  return {
    ...shape,
    points: shape.points.map((point) => ({ x: point.x + deltaX, y: point.y + deltaY })),
  }
}

function constrainShape(start: WhiteboardPoint, end: WhiteboardPoint): WhiteboardPoint {
  const side = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y))
  return {
    x: start.x + Math.sign(end.x - start.x || 1) * side,
    y: start.y + Math.sign(end.y - start.y || 1) * side,
  }
}

export function WhiteboardCanvas({
  color, fillColor, strokeWidth, fontSize, tool, shapes, cursors,
  onLocalEvent, onPreviewShape, onCursorMove, authorId, authorName, onCanvasReady,
  showGrid = true,
}: WhiteboardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const boundsRef = useRef<DOMRect | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const previewRef = useRef<WhiteboardShape | null>(null)
  const cursorRef = useRef<{ point: WhiteboardPoint; size: number } | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const viewportRef = useRef<Viewport>({ x: 0, y: 0, scale: 1 })
  const movingTextRef = useRef<string | null>(null)
  const textHitOnPointerDownRef = useRef(false)
  const textCommittedRef = useRef(false)
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null)
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, scale: 1 })
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null)
  const eraseSize = Math.max(18, strokeWidth * 3)

  useEffect(() => {
    viewportRef.current = viewport
  }, [viewport])

  const paintStaticLayer = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const bounds = boundsRef.current ?? canvas.getBoundingClientRect()
    boundsRef.current = bounds
    const pixelRatio = window.devicePixelRatio || 1
    const pixelWidth = Math.round(bounds.width * pixelRatio)
    const pixelHeight = Math.round(bounds.height * pixelRatio)
    if (pixelWidth <= 0 || pixelHeight <= 0) return

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }

    if (!staticCanvasRef.current) {
      staticCanvasRef.current = document.createElement('canvas')
    }
    const staticCanvas = staticCanvasRef.current
    if (staticCanvas.width !== pixelWidth || staticCanvas.height !== pixelHeight) {
      staticCanvas.width = pixelWidth
      staticCanvas.height = pixelHeight
    }

    const staticCtx = staticCanvas.getContext('2d')
    if (!staticCtx) return
    staticCtx.setTransform(1, 0, 0, 1, 0, 0)
    staticCtx.clearRect(0, 0, pixelWidth, pixelHeight)
    staticCtx.setTransform(
      pixelRatio * viewport.scale,
      0,
      0,
      pixelRatio * viewport.scale,
      pixelRatio * viewport.x,
      pixelRatio * viewport.y
    )
    shapes.forEach((shape) => drawShape(staticCtx, shape))
  }, [shapes, viewport])

  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    if (canvas.width === 0 || canvas.height === 0) {
      paintStaticLayer()
    }
    const pixelRatio = window.devicePixelRatio || 1
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, canvas.width, canvas.height)
    if (staticCanvasRef.current && staticCanvasRef.current.width > 0 && staticCanvasRef.current.height > 0) {
      context.drawImage(staticCanvasRef.current, 0, 0)
    }

    context.setTransform(
      pixelRatio * viewport.scale,
      0,
      0,
      pixelRatio * viewport.scale,
      pixelRatio * viewport.x,
      pixelRatio * viewport.y
    )

    const preview = previewRef.current
    if (preview && !shapes.some((shape) => shape.id === preview.id)) {
      drawShape(context, preview)
    }
    const selectedShape = [...shapes, previewRef.current].find(
      (shape) => shape?.id === selectedShapeId
    )
    if (selectedShape) {
      const selectionBounds = shapeBounds(selectedShape, context)
      if (selectionBounds) {
        context.save()
        context.setLineDash([6 / viewport.scale, 4 / viewport.scale])
        context.strokeStyle = '#5b5fc7'
        context.lineWidth = 1.5 / viewport.scale
        context.strokeRect(
          selectionBounds.left - 6 / viewport.scale,
          selectionBounds.top - 6 / viewport.scale,
          selectionBounds.right - selectionBounds.left + 12 / viewport.scale,
          selectionBounds.bottom - selectionBounds.top + 12 / viewport.scale
        )
        context.restore()
      }
    }
    if (tool === 'ERASER' && cursorRef.current) {
      context.beginPath()
      context.arc(cursorRef.current.point.x, cursorRef.current.point.y, cursorRef.current.size / 2, 0, Math.PI * 2)
      context.strokeStyle = '#5b5fc7'
      context.lineWidth = 1.5
      context.stroke()
    }
  }, [shapes, tool, viewport, selectedShapeId, paintStaticLayer])

  const scheduleRedraw = useCallback(() => {
    if (rafIdRef.current !== null) return
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null
      redraw()
    })
  }, [redraw])

  useEffect(() => {
    paintStaticLayer()
    redraw()
  }, [paintStaticLayer, redraw])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    onCanvasReady(canvas)
    const updateBounds = () => {
      boundsRef.current = canvas.getBoundingClientRect()
      paintStaticLayer()
      redraw()
    }
    const observer = new ResizeObserver(updateBounds)
    observer.observe(canvas)
    window.addEventListener('resize', updateBounds)
    window.addEventListener('scroll', updateBounds, true)
    updateBounds()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateBounds)
      window.removeEventListener('scroll', updateBounds, true)
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      onCanvasReady(null)
    }
  }, [onCanvasReady, paintStaticLayer, redraw])

  const emitErase = (point: WhiteboardPoint) => {
    onLocalEvent({ action: 'ERASE', point, eraserSize: eraseSize })
  }

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return
    boundsRef.current = event.currentTarget.getBoundingClientRect()
    const point = pointFromEvent(event, viewportRef.current, boundsRef.current)
    if (tool === 'PAN') {
      event.currentTarget.setPointerCapture(event.pointerId)
      dragRef.current = {
        kind: 'PAN',
        start: { x: event.clientX, y: event.clientY },
        viewport: viewportRef.current,
      }
      return
    }
    if (tool === 'SELECT') {
      const context = event.currentTarget.getContext('2d') ?? undefined
      const selectedShape = [...shapes].reverse().find((shape) => hitTest(shape, point, context))
      setSelectedShapeId(selectedShape?.id ?? null)
      if (!selectedShape) return
      event.currentTarget.setPointerCapture(event.pointerId)
      dragRef.current = {
        kind: 'SHAPE',
        start: point,
        shape: selectedShape,
        shapeId: selectedShape.id,
      }
      previewRef.current = selectedShape
      redraw()
      return
    }
    if (tool === 'TEXT') {
      textHitOnPointerDownRef.current = false
      const context = event.currentTarget.getContext('2d')
      const textShape = [...shapes].reverse().find((shape) => {
        if (shape.type !== 'TEXT' || !shape.text || !context || !shape.points[0]) return false
        const shapeFontSize = shape.fontSize || 20
        context.font = `${shapeFontSize}px sans-serif`
        const lines = shape.text.split('\n')
        const width = Math.max(...lines.map((line) => context.measureText(line).width))
        const height = lines.length * shapeFontSize * 1.25
        return point.x >= shape.points[0].x - 4
          && point.x <= shape.points[0].x + width + 4
          && point.y >= shape.points[0].y - 4
          && point.y <= shape.points[0].y + height + 4
      })
      if (textShape) {
        textHitOnPointerDownRef.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
        movingTextRef.current = textShape.id
      } else {
        textCommittedRef.current = false
        setTextDraft({ point, text: '' })
      }
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    if (tool === 'ERASER') {
      cursorRef.current = { point, size: eraseSize }
      emitErase(point)
      redraw()
      return
    }
    previewRef.current = {
      id: crypto.randomUUID(),
      type: shapeTypeForTool(tool),
      points: [point],
      strokeColor: color,
      strokeWidth,
      authorId,
      authorName,
      fillColor,
      fontSize,
    }
    redraw()
  }

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = pointFromEvent(event, viewportRef.current, boundsRef.current)
    onCursorMove(point)
    if (dragRef.current?.kind === 'PAN') {
      const startViewport = dragRef.current.viewport
      if (!startViewport) return
      setViewport({
        ...startViewport,
        x: startViewport.x + event.clientX - dragRef.current.start.x,
        y: startViewport.y + event.clientY - dragRef.current.start.y,
      })
      return
    }
    if (dragRef.current?.kind === 'SHAPE' && dragRef.current.shape) {
      const deltaX = point.x - dragRef.current.start.x
      const deltaY = point.y - dragRef.current.start.y
      const movedShape = translateShape(dragRef.current.shape, deltaX, deltaY)
      previewRef.current = movedShape
      onPreviewShape(movedShape)
      scheduleRedraw()
      return
    }
    if (movingTextRef.current) {
      onLocalEvent({ action: 'MOVE', shapeId: movingTextRef.current, point })
      return
    }
    if (tool === 'ERASER') {
      cursorRef.current = { point, size: eraseSize }
      if (event.buttons !== 0) emitErase(point)
      scheduleRedraw()
      return
    }
    if (!previewRef.current) return
    if (tool === 'PENCIL') {
      const pts = previewRef.current.points
      const last = pts[pts.length - 1]
      if (last) {
        const dx = point.x - last.x
        const dy = point.y - last.y
        if (dx * dx + dy * dy < 4) return
      }
      pts.push(point)
    } else {
      const end = event.shiftKey && (tool === 'RECTANGLE' || tool === 'ELLIPSE')
        ? constrainShape(previewRef.current.points[0], point)
        : point
      previewRef.current.points = [previewRef.current.points[0], end]
    }
    onPreviewShape({ ...previewRef.current, points: [...previewRef.current.points] })
    scheduleRedraw()
  }

  const finishStroke = (event: PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.kind === 'PAN') {
      dragRef.current = null
      return
    }
    if (dragRef.current?.kind === 'SHAPE') {
      if (previewRef.current) onLocalEvent({ action: 'DRAW', shape: previewRef.current })
      previewRef.current = null
      dragRef.current = null
      redraw()
      return
    }
    if (movingTextRef.current) {
      onLocalEvent({
        action: 'MOVE',
        shapeId: movingTextRef.current,
        point: pointFromEvent(event, viewportRef.current),
      })
      movingTextRef.current = null
      return
    }
    const shape = previewRef.current
    if (!shape) return
    const point = pointFromEvent(event, viewportRef.current, boundsRef.current)
    if (tool === 'PENCIL') shape.points.push(point)
    else {
      const end = event.shiftKey && (tool === 'RECTANGLE' || tool === 'ELLIPSE')
        ? constrainShape(shape.points[0], point)
        : point
      shape.points = [shape.points[0], end]
    }
    previewRef.current = null
    onLocalEvent({ action: 'DRAW', shape })
    redraw()
  }

  const commitText = (text: string) => {
    const draft = textDraft
    if (!draft || textCommittedRef.current) return
    textCommittedRef.current = true
    setTextDraft(null)
    if (!text.trim()) return
    onLocalEvent({
      action: 'DRAW',
      shape: {
        id: crypto.randomUUID(),
        type: 'TEXT',
        points: [draft.point],
        strokeColor: color,
        strokeWidth,
        authorId,
        authorName,
        text: text.trim(),
        fontSize,
        fillColor: 'transparent',
      },
    })
  }

  const handleDoubleClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if (tool === 'TEXT' && textHitOnPointerDownRef.current) {
      textHitOnPointerDownRef.current = false
      event.preventDefault()
    }
  }

  const cancelStroke = () => {
    previewRef.current = null
    movingTextRef.current = null
    dragRef.current = null
    redraw()
  }

  const setZoom = useCallback((nextScale: number, anchor?: WhiteboardPoint) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const scale = Math.min(3, Math.max(0.25, nextScale))
    const bounds = canvas.getBoundingClientRect()
    const anchorPoint = anchor || { x: bounds.width / 2, y: bounds.height / 2 }
    setViewport((current) => ({
      scale,
      x: anchorPoint.x - (anchorPoint.x - current.x) * (scale / current.scale),
      y: anchorPoint.y - (anchorPoint.y - current.y) * (scale / current.scale),
    }))
  }, [])

  const handleWheel = useCallback((event: globalThis.WheelEvent) => {
    event.preventDefault()
    event.stopPropagation()
    const canvas = canvasRef.current
    if (!canvas) return
    const bounds = canvas.getBoundingClientRect()
    const anchor = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    if (event.ctrlKey || event.metaKey) {
      setZoom(viewportRef.current.scale * (event.deltaY > 0 ? 0.9 : 1.1), anchor)
      return
    }
    setViewport((current) => ({
      ...current,
      x: current.x - event.deltaX,
      y: current.y - event.deltaY,
    }))
  }, [setZoom])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', handleWheel)
  }, [handleWheel])

  const resetView = () => setViewport({ x: 0, y: 0, scale: 1 })

  const worldStep = 24 * viewport.scale < 10 ? 48 : 24
  const gridStep = worldStep * viewport.scale
  const dotRadius = Math.max(0.85, Math.min(2, 1.15 * Math.sqrt(viewport.scale)))
  const gridStyle = showGrid
    ? {
        backgroundImage: `radial-gradient(circle, rgba(156, 163, 175, 0.55) ${dotRadius}px, transparent ${dotRadius}px)`,
        backgroundSize: `${gridStep}px ${gridStep}px`,
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
      }
    : undefined

  return (
    <div className="relative h-full w-full overflow-hidden" style={gridStyle} data-whiteboard-viewport>
      <canvas
        ref={canvasRef}
        aria-label="Bảng vẽ cộng tác"
        style={{
          cursor: tool === 'PENCIL'
            || tool === 'RECTANGLE'
            || tool === 'ELLIPSE'
            || tool === 'LINE'
            || tool === 'ARROW'
            ? drawingCursor
            : undefined,
        }}
        className={`block h-full w-full touch-none ${
          tool === 'TEXT'
            ? 'cursor-text'
            : tool === 'ERASER'
              ? 'cursor-none'
              : tool === 'PAN'
                ? 'cursor-grab active:cursor-grabbing'
                : tool === 'SELECT'
                  ? 'cursor-default'
                  : 'cursor-crosshair'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={cancelStroke}
        onDoubleClick={handleDoubleClick}
      />
      <div className="absolute bottom-3 right-3 z-30 flex items-center gap-1 rounded-lg border border-[var(--teams-border)] bg-[var(--teams-surface)] p-1 text-[var(--teams-text-primary)] shadow-md">
        <button type="button" onClick={() => setZoom(viewport.scale / 1.2)} className="h-7 w-7 rounded hover:bg-[var(--teams-surface-hover)]" title="Thu nhỏ" aria-label="Thu nhỏ bảng vẽ">−</button>
        <button type="button" onClick={resetView} className="h-7 min-w-12 rounded px-1.5 text-xs font-medium hover:bg-[var(--teams-surface-hover)]" title="Đặt lại tỷ lệ" aria-label="Đặt lại tỷ lệ bảng vẽ">{Math.round(viewport.scale * 100)}%</button>
        <button type="button" onClick={() => setZoom(viewport.scale * 1.2)} className="h-7 w-7 rounded hover:bg-[var(--teams-surface-hover)]" title="Phóng lớn" aria-label="Phóng lớn bảng vẽ">+</button>
      </div>
      {textDraft && (
        <div
          autoFocus
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Nhập nội dung hộp văn bản"
          data-placeholder="Nhập văn bản..."
          onInput={(event) => setTextDraft({ ...textDraft, text: event.currentTarget.innerText })}
          onBlur={(event) => commitText(event.currentTarget.innerText)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              textCommittedRef.current = true
              setTextDraft(null)
            } else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              commitText(event.currentTarget.innerText)
            }
          }}
          style={{
            left: textDraft.point.x * viewport.scale + viewport.x,
            top: textDraft.point.y * viewport.scale + viewport.y,
            color,
            fontSize,
            minWidth: 180,
            minHeight: fontSize + 8,
            whiteSpace: 'pre-wrap',
          }}
          className="absolute z-10 min-w-44 rounded border border-[#5b5fc7] bg-white/95 p-1 outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-[#8a8886]"
        />
      )}
      {cursors.map((cursor) => (
        <div
          key={cursor.userId}
          className="pointer-events-none absolute z-20 whitespace-nowrap"
          style={{
            left: cursor.point.x * viewport.scale + viewport.x,
            top: cursor.point.y * viewport.scale + viewport.y,
            color: cursor.color,
          }}
        >
          <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden="true">
            <path d="M1 1v15l4-4 3 6 3-1.5-3-6h6L1 1z" stroke="white" strokeWidth="1" />
          </svg>
          <span className="ml-3 rounded px-2 py-0.5 text-xs font-medium text-white" style={{ backgroundColor: cursor.color }}>
            {cursor.authorName}
          </span>
        </div>
      ))}
    </div>
  )
}
