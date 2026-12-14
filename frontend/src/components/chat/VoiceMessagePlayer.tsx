import React, { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

// Chỉ cho phép một tin nhắn thoại phát tại một thời điểm trong toàn ứng dụng
let currentlyPlayingAudio: HTMLAudioElement | null = null

interface VoiceMessagePlayerProps {
  src: string
  durationMs?: number
  isMe: boolean
}

const formatMs = (value: number): string => {
  const totalSeconds = Math.max(0, Math.round(value / 1000))
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`
}

export const VoiceMessagePlayer: React.FC<VoiceMessagePlayerProps> = ({ src, durationMs, isMe }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentMs, setCurrentMs] = useState(0)
  const [totalMs, setTotalMs] = useState(durationMs ?? 0)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const handleTimeUpdate = () => setCurrentMs(audio.currentTime * 1000)
    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalMs(audio.duration * 1000)
      }
    }
    const handleEnded = () => {
      setIsPlaying(false)
      setCurrentMs(0)
      audio.currentTime = 0
    }
    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)

    audio.addEventListener('timeupdate', handleTimeUpdate)
    audio.addEventListener('loadedmetadata', handleLoadedMetadata)
    audio.addEventListener('ended', handleEnded)
    audio.addEventListener('play', handlePlay)
    audio.addEventListener('pause', handlePause)

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate)
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata)
      audio.removeEventListener('ended', handleEnded)
      audio.removeEventListener('play', handlePlay)
      audio.removeEventListener('pause', handlePause)
      audio.pause()
      if (currentlyPlayingAudio === audio) currentlyPlayingAudio = null
    }
  }, [])

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      if (currentlyPlayingAudio && currentlyPlayingAudio !== audio) {
        currentlyPlayingAudio.pause()
      }
      currentlyPlayingAudio = audio
      void audio.play().catch(() => undefined)
    } else {
      audio.pause()
    }
  }

  const handleSeek = (event: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current
    if (!audio || totalMs <= 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    audio.currentTime = (totalMs / 1000) * ratio
    setCurrentMs(totalMs * ratio)
  }

  const progress = totalMs > 0 ? Math.min(100, (currentMs / totalMs) * 100) : 0
  const displayMs = isPlaying || currentMs > 0 ? currentMs : totalMs

  return (
    <div className="flex items-center gap-2.5 min-w-[190px] py-0.5">
      <button
        type="button"
        onClick={togglePlay}
        className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
          isMe ? 'bg-white/25 hover:bg-white/35 text-white' : 'bg-[#5B5FC7] hover:bg-[#4f52b2] text-white'
        }`}
        title={isPlaying ? 'Tạm dừng' : 'Phát tin nhắn thoại'}
        aria-label={isPlaying ? 'Tạm dừng tin nhắn thoại' : 'Phát tin nhắn thoại'}
      >
        {isPlaying ? <Pause size={16} /> : <Play size={16} />}
      </button>

      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
        <div
          onClick={handleSeek}
          className={`h-1.5 w-full rounded-full cursor-pointer ${isMe ? 'bg-black/25' : 'bg-white/15'}`}
          role="slider"
          aria-label="Tiến trình tin nhắn thoại"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <div
            className={`h-full rounded-full ${isMe ? 'bg-white/85' : 'bg-[#8f93ff]'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className={`text-[11px] tabular-nums ${isMe ? 'text-indigo-100/90' : 'text-gray-400'}`}>
          {formatMs(displayMs)} / {formatMs(totalMs)}
        </span>
      </div>

      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />
    </div>
  )
}
