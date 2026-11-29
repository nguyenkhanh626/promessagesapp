#!/usr/bin/env node
/**
 * Kịch bản kiểm thử tải nhẹ WebSocket STOMP (50 - 100 kết nối đồng thời) cho ProMessagesApp.
 *
 * Cách chạy (yêu cầu Node.js >= 21 hỗ trợ global WebSocket, khi Backend đang chạy ở cổng 8080):
 *   node scripts/ws-load-test.mjs
 *
 * Tuỳ chọn biến môi trường:
 *   WS_URL=ws://localhost:8080/ws
 *   CLIENTS=60
 *   MESSAGES=30
 *   CONVERSATION_ID=00000000-0000-0000-0000-000000000001
 *   JWT_TOKEN=<optional-bearer-jwt>
 */

const WS_URL = process.env.WS_URL || 'ws://localhost:8080/ws'
const CLIENTS = Number(process.env.CLIENTS || 60)
const MESSAGES = Number(process.env.MESSAGES || 30)
const CONVERSATION_ID = process.env.CONVERSATION_ID || '00000000-0000-0000-0000-000000000001'
const JWT_TOKEN = process.env.JWT_TOKEN || ''

function buildStompFrame(command, headers = {}, body = '') {
  const headerLines = Object.entries(headers).map(([k, v]) => `${k}:${v}`)
  return `${command}\n${headerLines.join('\n')}\n\n${body}\0`
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[idx]
}

async function runLoadTest() {
  if (typeof WebSocket === 'undefined') {
    console.error('Yêu cầu Node.js >= 21 (có sẵn global WebSocket) để chạy kịch bản này.')
    process.exit(1)
  }

  console.log(`🚀 Bắt đầu Load Test STOMP: ${CLIENTS} kết nối -> ${WS_URL}`)
  const expectedDeliveries = CLIENTS * MESSAGES
  const latencies = []
  let receivedCount = 0

  let resolveAllDelivered
  const allDeliveredPromise = new Promise((resolve) => {
    resolveAllDelivered = resolve
  })

  const sockets = await Promise.all(
    Array.from({ length: CLIENTS }, (_, idx) => {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(WS_URL)
        const userEmail = `loaduser${idx}@promessages.vn`

        ws.onopen = () => {
          const connectHeaders = {
            'accept-version': '1.2',
            'heart-beat': '0,0',
            ...(JWT_TOKEN ? { Authorization: `Bearer ${JWT_TOKEN}` } : { user: userEmail }),
          }
          ws.send(buildStompFrame('CONNECT', connectHeaders))
        }

        ws.onmessage = (event) => {
          const data = String(event.data)
          if (data.startsWith('CONNECTED')) {
            ws.send(
              buildStompFrame('SUBSCRIBE', {
                id: `sub-${idx}`,
                destination: `/topic/chat/${CONVERSATION_ID}`,
              })
            )
            resolve(ws)
          } else if (data.startsWith('MESSAGE')) {
            const now = performance.now()
            const match = data.match(/BENCH_TS:([0-9.]+):/)
            if (match) {
              latencies.push(now - Number(match[1]))
            }
            receivedCount += 1
            if (receivedCount >= expectedDeliveries) {
              resolveAllDelivered()
            }
          }
        }

        ws.onerror = (err) => reject(err)
      })
    })
  )

  console.log(`✅ Đã kết nối & subscribe thành công ${sockets.length}/${CLIENTS} phiên STOMP.`)
  await new Promise((r) => setTimeout(r, 300))

  const startWall = performance.now()
  for (let m = 0; m < MESSAGES; m++) {
    const sender = sockets[m % sockets.length]
    const payload = JSON.stringify({
      conversationId: CONVERSATION_ID,
      content: `BENCH_TS:${performance.now().toFixed(3)}:Message #${m + 1}`,
      messageType: 'TEXT',
    })
    sender.send(
      buildStompFrame(
        'SEND',
        {
          destination: '/app/chat.sendMessage',
          'content-type': 'application/json',
        },
        payload
      )
    )
  }

  await Promise.race([
    allDeliveredPromise,
    new Promise((resolve) => setTimeout(resolve, 15000)),
  ])
  const totalWallMs = performance.now() - startWall

  latencies.sort((a, b) => a - b)
  const p50 = percentile(latencies, 50)
  const p95 = percentile(latencies, 95)
  const p99 = percentile(latencies, 99)

  console.log('\n================ STOMP LOAD TEST SUMMARY ================')
  console.log(`Concurrent Connections : ${CLIENTS}`)
  console.log(`Messages Published     : ${MESSAGES}`)
  console.log(`Total Deliveries       : ${receivedCount} / ${expectedDeliveries} (${((receivedCount / expectedDeliveries) * 100).toFixed(1)}%)`)
  console.log(`Total Wall Time        : ${totalWallMs.toFixed(1)} ms`)
  console.log(`Latency p50 (Median)   : ${p50.toFixed(2)} ms`)
  console.log(`Latency p95            : ${p95.toFixed(2)} ms`)
  console.log(`Latency p99            : ${p99.toFixed(2)} ms`)
  console.log('=========================================================')

  for (const ws of sockets) {
    try {
      ws.send(buildStompFrame('DISCONNECT'))
      ws.close()
    } catch {
      // Ignore close error
    }
  }

  process.exit(receivedCount === expectedDeliveries ? 0 : 1)
}

runLoadTest().catch((err) => {
  console.error('❌ Load test thất bại:', err)
  process.exit(1)
})
