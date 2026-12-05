// demo/index.js — demo mode switch.
//
// Turn on with `npm run demo` (dev server) or `npm run build:demo` (static build in dist-demo/).
// Every /api request is answered in the browser from demo/mockApi.js, so the dashboard works
// with no server, database or internet connection. Nothing is sent anywhere.
import axios from 'axios'

export const IS_DEMO = import.meta.env.MODE === 'demo' || String(import.meta.env.VITE_DEMO_MODE || '').toLowerCase() === 'true'

let installed = false

export async function installDemoMode() {
  if (!IS_DEMO || installed) return
  installed = true
  const { handle } = await import('./mockApi')
  const delay = () => new Promise((r) => setTimeout(r, 120 + Math.random() * 200))

  // fetch() — used by the auth service
  const realFetch = window.fetch.bind(window)
  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url
    if (!url.includes('/api/')) return realFetch(input, init)
    await delay()
    let body = null
    try {
      body = init.body ? JSON.parse(init.body) : null
    } catch {
      body = null
    }
    const res = handle((init.method || 'GET').toUpperCase(), url, body)
    const isBlob = res.body instanceof Blob
    return new Response(isBlob ? res.body : JSON.stringify(res.body), {
      status: res.status,
      headers: { 'Content-Type': isBlob ? res.body.type : 'application/json' },
    })
  }

  // axios — used by the library service
  axios.defaults.adapter = async (config) => {
    await delay()
    const url = axios.getUri(config)
    let body = config.data
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body)
      } catch {
        /* keep as is */
      }
    }
    const res = handle((config.method || 'get').toUpperCase(), url, body)
    const response = { data: res.body, status: res.status, statusText: String(res.status), headers: { 'content-type': res.body instanceof Blob ? res.body.type : 'application/json' }, config, request: {} }
    if (res.status >= 400) {
      const err = new Error(res.body?.message || `Request failed with status ${res.status}`)
      err.response = response
      err.config = config
      throw err
    }
    return response
  }
}
