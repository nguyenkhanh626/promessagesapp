/**
 * Quản lý vòng đời WebRTC PeerConnection cho Cuộc gọi Thoại & Video 1-1
 * Hỗ trợ đàm phán Audio & Video SDP HD, thay thế Video Track trực tiếp (Track Replacement),
 * và bắt trạng thái kết nối đường truyền ICE.
 */

const DEFAULT_RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 4,
}

export class WebRtcManager {
  private rtcConfig: RTCConfiguration = DEFAULT_RTC_CONFIG
  private peerConnection: RTCPeerConnection | null = null
  private localStream: MediaStream | null = null
  private remoteStream: MediaStream | null = null
  private pendingIceCandidates: RTCIceCandidateInit[] = []
  private onRemoteStreamCallback: ((stream: MediaStream) => void) | null = null
  private onIceCandidateCallback: ((candidate: RTCIceCandidate) => void) | null = null
  private onIceStateCallback: ((state: RTCIceConnectionState) => void) | null = null

  public setIceServers(iceServers: RTCIceServer[]) {
    if (Array.isArray(iceServers) && iceServers.length > 0) {
      this.rtcConfig = { iceServers, iceCandidatePoolSize: 4 }
    }
  }

  public getPeerConnection(): RTCPeerConnection | null {
    return this.peerConnection
  }

  public init(
    onRemoteStream: (stream: MediaStream) => void,
    onIceCandidate: (candidate: RTCIceCandidate) => void,
    onIceStateChange?: (state: RTCIceConnectionState) => void
  ) {
    this.close()

    this.onRemoteStreamCallback = onRemoteStream
    this.onIceCandidateCallback = onIceCandidate
    this.onIceStateCallback = onIceStateChange || null

    this.peerConnection = new RTCPeerConnection(this.rtcConfig)
    this.remoteStream = new MediaStream()

    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.onIceCandidateCallback) {
        this.onIceCandidateCallback(event.candidate)
      }
    }

    this.peerConnection.ontrack = (event) => {
      console.log('🎬 [WebRTC] Nhận remote track:', event.track.kind, event.track.id)
      if (event.streams && event.streams[0]) {
        this.remoteStream = event.streams[0]
        this.onRemoteStreamCallback?.(event.streams[0])
      } else if (this.remoteStream) {
        // Nếu không có streams gom nhóm, thêm track vào stream đích
        this.remoteStream.addTrack(event.track)
        this.onRemoteStreamCallback?.(this.remoteStream)
      }
    }

    this.peerConnection.onconnectionstatechange = () => {
      console.log('📡 [WebRTC] Connection State:', this.peerConnection?.connectionState)
    }

    this.peerConnection.oniceconnectionstatechange = () => {
      const state = this.peerConnection?.iceConnectionState || 'closed'
      console.log('❄️ [WebRTC] ICE Connection State:', state)
      this.onIceStateCallback?.(state)
    }
  }

  /**
   * Đưa toàn bộ các track của localStream (cả Audio và Video nếu có) vào PeerConnection
   */
  public setLocalStream(stream: MediaStream) {
    this.localStream = stream
    if (!this.peerConnection) return

    stream.getTracks().forEach((track) => {
      // Kiểm tra xem track này đã được add trước đó chưa
      const senders = this.peerConnection?.getSenders() || []
      const exists = senders.some((s) => s.track?.id === track.id)
      if (!exists) {
        this.peerConnection?.addTrack(track, stream)
      }
    })
  }

  public getLocalStream(): MediaStream | null {
    return this.localStream
  }

  public getRemoteStream(): MediaStream | null {
    return this.remoteStream
  }

  public getIceConnectionState(): RTCIceConnectionState {
    return this.peerConnection?.iceConnectionState || 'new'
  }

  /**
   * Thay thế Video Track trực tiếp khi người dùng chuyển đổi Camera hoặc Chia sẻ màn hình
   * mà không cần tạo lại phiên đàm phán WebRTC (No Renegotiation)
   */
  public async replaceVideoTrack(newTrack: MediaStreamTrack | null): Promise<boolean> {
    if (!this.peerConnection) return false

    const senders = this.peerConnection.getSenders()
    const videoSender = senders.find((s) => s.track?.kind === 'video' || s.track === null)

    if (videoSender) {
      await videoSender.replaceTrack(newTrack)
      console.log('🎥 [WebRTC] Đã thay thế Video Track thành công:', newTrack?.label || 'null')
      return true
    } else if (newTrack) {
      // Nếu chưa có sender video (ví dụ cuộc gọi bắt đầu là Audio-only), thêm mới track
      const targetStream = this.localStream || new MediaStream([newTrack])
      this.peerConnection.addTrack(newTrack, targetStream)
      return true
    }
    return false
  }

  /**
   * Thay thế Audio Track trực tiếp khi đổi Microphone
   */
  public async replaceAudioTrack(newTrack: MediaStreamTrack): Promise<boolean> {
    if (!this.peerConnection) return false

    const senders = this.peerConnection.getSenders()
    const audioSender = senders.find((s) => s.track?.kind === 'audio')

    if (audioSender) {
      await audioSender.replaceTrack(newTrack)
      console.log('🎤 [WebRTC] Đã thay thế Audio Track thành công:', newTrack.label)
      return true
    }
    return false
  }

  /**
   * Tạo WebRTC SDP Offer (hỗ trợ cả Audio và Video)
   */
  public async createOffer(isVideo = false): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection chưa được khởi tạo')
    }

    const offer = await this.peerConnection.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: isVideo,
    })

    // Tùy chỉnh SDP munging để tối ưu codec video (VP8/H264) nếu cần
    await this.peerConnection.setLocalDescription(offer)
    return offer
  }

  /**
   * Tạo Offer với cờ iceRestart: true để phục hồi kết nối khi rớt mạng tạm thời
   */
  public async createIceRestartOffer(): Promise<RTCSessionDescriptionInit | null> {
    if (!this.peerConnection) return null
    try {
      const offer = await this.peerConnection.createOffer({ iceRestart: true })
      await this.peerConnection.setLocalDescription(offer)
      console.log('🔄 [WebRTC] Đã tạo ICE Restart Offer')
      return offer
    } catch (err) {
      console.warn('⚠️ [WebRTC] Lỗi khi tạo ICE Restart Offer:', err)
      return null
    }
  }

  /**
   * Điều chỉnh giới hạn băng thông Video (maxBitrate) thích ứng khi mạng yếu
   */
  public async applyMaxVideoBitrate(maxBitrateBps: number | null): Promise<void> {
    if (!this.peerConnection) return
    const videoSender = this.peerConnection.getSenders().find((s) => s.track?.kind === 'video')
    if (!videoSender) return

    try {
      const params = videoSender.getParameters()
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}]
      }
      if (maxBitrateBps && maxBitrateBps > 0) {
        params.encodings[0].maxBitrate = maxBitrateBps
      } else {
        delete params.encodings[0].maxBitrate
      }
      await videoSender.setParameters(params)
    } catch (err) {
      console.warn('⚠️ [WebRTC] Không thể cập nhật maxBitrate video:', err)
    }
  }

  /**
   * Tiếp nhận Offer và tạo SDP Answer phản hồi
   */
  public async handleOfferAndCreateAnswer(
    offer: RTCSessionDescriptionInit
  ): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection chưa được khởi tạo')
    }

    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer))
    await this.flushPendingIceCandidates()
    const answer = await this.peerConnection.createAnswer()
    await this.peerConnection.setLocalDescription(answer)
    return answer
  }

  /**
   * Tiếp nhận Answer hoàn tất quá trình bắt tay WebRTC
   */
  public async handleAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.peerConnection) {
      throw new Error('PeerConnection chưa được khởi tạo')
    }

    if (this.peerConnection.signalingState !== 'stable') {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer))
      await this.flushPendingIceCandidates()
    }
  }

  /**
   * Nạp ICE Candidate nhận từ đối phương (hàng đợi nếu chưa có remoteDescription)
   */
  public async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.peerConnection || !this.peerConnection.remoteDescription) {
      this.pendingIceCandidates.push(candidate)
      return
    }
    try {
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate))
    } catch (e) {
      console.warn('Không thể nạp ICE Candidate:', e)
    }
  }

  private async flushPendingIceCandidates(): Promise<void> {
    if (!this.peerConnection || this.pendingIceCandidates.length === 0) return

    const queued = [...this.pendingIceCandidates]
    this.pendingIceCandidates = []

    for (const candidate of queued) {
      try {
        await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate))
      } catch (e) {
        console.warn('Không thể nạp ICE Candidate từ hàng đợi:', e)
      }
    }
  }

  /**
   * Đóng kết nối WebRTC và dọn dẹp tài nguyên
   */
  public close() {
    this.pendingIceCandidates = []
    if (this.peerConnection) {
      this.peerConnection.ontrack = null
      this.peerConnection.onicecandidate = null
      this.peerConnection.oniceconnectionstatechange = null
      this.peerConnection.onconnectionstatechange = null
      this.peerConnection.close()
      this.peerConnection = null
    }
    this.localStream = null
    this.remoteStream = null
  }
}

export const webrtcManager = new WebRtcManager()
