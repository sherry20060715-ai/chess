import { search } from './ai.js'

self.onmessage = (e) => {
  const { id, state, options } = e.data
  const result = search(state, options)
  self.postMessage({ id, ...result })
}
