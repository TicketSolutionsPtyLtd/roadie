import { useState } from 'react'

// The moment a hydration run reads, server and client alike.
export const Now = function Now() {
  const [now] = useState(() => new Date())
  return <time>{now.toISOString()}</time>
}
