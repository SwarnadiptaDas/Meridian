import { useEffect, useRef } from 'react'

export function useWebSocket<T>(url: string, onMessage: (data: T) => void) {
  const cbRef = useRef(onMessage)
  cbRef.current = onMessage

  useEffect(() => {
    let ws: WebSocket
    let timer: ReturnType<typeof setTimeout>

    const connect = () => {
      ws = new WebSocket(url)
      ws.onmessage = (e) => {
        try { cbRef.current(JSON.parse(e.data)) } catch {}
      }
      ws.onclose = () => { timer = setTimeout(connect, 2000) }
    }
    connect()
    return () => { ws?.close(); clearTimeout(timer) }
  }, [url])
}
