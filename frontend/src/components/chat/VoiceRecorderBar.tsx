import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Pause, Play, Send, Trash2 } from 'lucide-react'

const MAX_SECONDS = 60
const BAR_COUNT = 28

interface VoiceRecorderBarProps {
  onSend: (file: File, durationMs: number) => Promise<void>
  onCancel: () => void
  isSending: boolean
}

type RecorderPhase = 'recording' | 'ready'

const pickMimeType = (): string | undefined => {
  if (typeof MediaRecorder === 'undefined') return undefined
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4',
  ]
  return candidates.find((type) => MediaRecorder.isTypeSupported?.(type))
}

const extensionFor = (mime: string): string => {
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a'
  return 'weba'
}

const formatClock = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.min(MAX_SECONDS, totalSeconds))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

export const VoiceRecorderBar: React.FC<VoiceRecorderBarProps> = ({ onSend, onCancel, isSending }) => {
  const [phase, setPhase] = useState<RecorderPhase>('recording')
  const [seconds, setSeconds] = useState(0)
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.12))
  const [error, setError] = useState<string | null>(null)
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false)

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const blobRef = useRef<Blob | null>(null)
  const previewUrlRef = useRef<string | null>(null)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null)
  const timerRef = useRef<number | null>(null)
  const maxTimerRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number | null>(null)
  const secondsRef = useRef(0)
  const mountedRef = useRef(true)
  const pendingBlobResolverRef = useRef<((blob: Blob | null) => void) | null>(null)

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    audioCtxRef.current?.close().catch(() => undefined)
    audioCtxRef.current = null
  }, [])

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (maxTimerRef.current !== null) {
      clearTimeout(maxTimerRef.current)
      maxTimerRef.current = null
    }
  }, [])

  const finalize = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const recorder = recorderRef.current
      if (!recorder || recorder.state === 'inactive') {
        resolve(blobRef.current)
        return
      }
      pendingBlobResolverRef.current = resolve
      recorder.stop()
      clearTimers()
    })
  }, [clearTimers, stopMeter, stopStream])

  useEffect(() => {
    mountedRef.current = true
    let cancelled = false

    const start = async () => {
      if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError('Trình duyệt không hỗ trợ ghi âm.')
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        const mimeType = pickMimeType()
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
        recorderRef.current = recorder
        chunksRef.current = []

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) chunksRef.current.push(event.data)
        }
        recorder.onstop = () => {
          stopMeter()
          stopStream()
          const type = recorder.mimeType || mimeType || 'audio/webm'
          const blob = new Blob(chunksRef.current, { type })
          blobRef.current = blob
          if (!mountedRef.current) {
            pendingBlobResolverRef.current?.(blob)
            pendingBlobResolverRef.current = null
            return
          }
          if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
          previewUrlRef.current = URL.createObjectURL(blob)
          setPhase('ready')
          const resolver = pendingBlobResolverRef.current
          pendingBlobResolverRef.current = null
          if (resolver) resolver(blob)
        }

        recorder.start(250)

        try {
          const AudioCtxCtor: typeof AudioContext =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
          const audioCtx = new AudioCtxCtor()
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume().catch(() => undefined)
          }
          audioCtxRef.current = audioCtx
          const source = audioCtx.createMediaStreamSource(stream)
          const analyser = audioCtx.createAnalyser()
          analyser.fftSize = 512
          analyser.smoothingTimeConstant = 0.55
          source.connect(analyser)
          const data = new Uint8Array(analyser.fftSize)
          const tick = () => {
            analyser.getByteTimeDomainData(data)
            let sumSquares = 0
            for (let i = 0; i < data.length; i += 1) {
              const normalized = (data[i] - 128) / 128
              sumSquares += normalized * normalized
            }
            const rms = Math.sqrt(sumSquares / data.length)
            const level = Math.max(0.08, Math.min(1, rms * 3.2))
            setLevels((prev) => {
              const next = prev.slice(1)
              next.push(level)
              return next
            })
            rafRef.current = requestAnimationFrame(tick)
          }
          rafRef.current = requestAnimationFrame(tick)
        } catch {
          // Đồng hồ sóng chỉ mang tính minh hoạ; bỏ qua nếu Web Audio không khả dụng.
        }

        timerRef.current = window.setInterval(() => {
          secondsRef.current += 1
          setSeconds(Math.min(MAX_SECONDS, secondsRef.current))
        }, 1000)

        maxTimerRef.current = window.setTimeout(() => {
          const activeRecorder = recorderRef.current
          if (activeRecorder && activeRecorder.state !== 'inactive') {
            activeRecorder.stop()
          }
          clearTimers()
        }, MAX_SECONDS * 1000)
      } catch {
        if (mountedRef.current) setError('Không thể truy cập micro. Vui lòng cấp quyền và thử lại.')
      }
    }

    void start()

    return () => {
      cancelled = true
      mountedRef.current = false
      const recorder = recorderRef.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      clearTimers()
      stopMeter()
      stopStream()
      previewAudioRef.current?.pause()
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [clearTimers, stopMeter, stopStream])

  const togglePreview = () => {
    const audio = previewAudioRef.current
    if (!audio) return
    if (audio.paused) {
      void audio.play().catch(() => undefined)
    } else {
      audio.pause()
    }
  }

  const handleSend = async () => {
    if (isSending) return
    setError(null)
    let blob = blobRef.current
    if (phase === 'recording') {
      blob = await finalize()
    }
    if (!blob) {
      setError('Không có bản ghi để gửi.')
      return
    }
    const mimeType = blob.type || 'audio/webm'
    const durationMs = Math.max(1000, Math.min(MAX_SECONDS, secondsRef.current || seconds) * 1000)
    const file = new File([blob], `voice-${Date.now()}.${extensionFor(mimeType)}`, { type: mimeType })
    previewAudioRef.current?.pause()
    await onSend(file, durationMs)
  }

  return (
    <div className="flex-1 flex items-center gap-2">
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onCancel}
        disabled={isSending}
        className="h-10 w-10 rounded-xl bg-[#2a2a33] hover:bg-rose-500/25 text-gray-300 hover:text-rose-300 disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
        title="Xóa bản ghi âm"
      >
        <Trash2 size={18} />
      </button>

      <div className="flex-1 flex items-center gap-3 bg-[#181818] border border-rose-500/50 rounded-xl px-4 py-2 min-h-[44px] overflow-hidden">
        {phase === 'recording' ? (
          <>
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
            <span className="tabular-nums text-sm font-semibold text-rose-300 shrink-0">
              {formatClock(seconds)}
            </span>
            <div className="flex-1 flex items-center gap-[3px] h-6 overflow-hidden">
              {levels.map((level, index) => (
                <span
                  key={index}
                  className="w-[3px] rounded-full bg-rose-400/80 transition-[height] duration-75"
                  style={{ height: `${Math.round(level * 100)}%` }}
                />
              ))}
            </div>
            <span className="text-[11px] text-gray-500 shrink-0">/ {formatClock(MAX_SECONDS)}</span>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={togglePreview}
              className="h-8 w-8 rounded-full bg-[#5B5FC7] hover:bg-[#4f52b2] text-white flex items-center justify-center shrink-0"
              title={isPreviewPlaying ? 'Tạm dừng' : 'Nghe lại'}
            >
              {isPreviewPlaying ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <span className="text-xs text-gray-300 shrink-0">Bản ghi {formatClock(seconds)}</span>
            <div className="flex-1" />
            <audio
              ref={previewAudioRef}
              src={previewUrlRef.current ?? undefined}
              onPlay={() => setIsPreviewPlaying(true)}
              onPause={() => setIsPreviewPlaying(false)}
              onEnded={() => setIsPreviewPlaying(false)}
              className="hidden"
            />
          </>
        )}
        {error && <span className="text-[11px] text-rose-300 truncate shrink-0 max-w-[180px]">{error}</span>}
      </div>

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleSend}
        disabled={isSending}
        className="h-10 w-10 rounded-xl bg-[#5B5FC7] hover:bg-[#4f52b2] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-white transition-all shadow-md active:scale-95 shrink-0"
        title="Gửi tin nhắn thoại"
      >
        {isSending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
      </button>
    </div>
  )
}
