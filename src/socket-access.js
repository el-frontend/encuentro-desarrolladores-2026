import { isIP } from 'node:net'
import { hostMatches } from './invitations.js'

const attemptWindow = 10 * 60_000
const maxFailures = 5
const joinTimeout = 30_000

const clientIp = (request) => normalizeIp(request.headers.get('CF-Connecting-IP'))

function normalizeIp(value) {
  const version = isIP(value || '')
  if (version === 4) return value
  if (version === 6 && !value.includes('%'))
    return new URL('http://[' + value + ']').hostname.slice(1, -1)
}

export function clientNetwork(request) {
  const ip = clientIp(request)
  if (!ip) return 'local'
  if (!ip.includes(':')) return ip
  const [head, tail] = ip.split('::')
  const groups = head ? head.split(':') : []
  if (tail !== undefined) {
    const suffix = tail ? tail.split(':') : []
    groups.push(...Array(8 - groups.length - suffix.length).fill('0'), ...suffix)
  }
  return groups.slice(0, 4).join(':') + '::/64'
}

export function hostNetworkAllowed(request, env) {
  if (env.ADMIN_ALLOWED_IPS === undefined) return true
  const ip = clientIp(request)
  return !!ip && env.ADMIN_ALLOWED_IPS.split(',').some((value) => normalizeIp(value.trim()) === ip)
}

export class HostAttempts {
  constructor(sql) {
    this.sql = sql
    sql.exec('CREATE TABLE IF NOT EXISTS host_failures (network TEXT NOT NULL, at INTEGER NOT NULL)')
    sql.exec('CREATE INDEX IF NOT EXISTS host_failures_at ON host_failures (at)')
    sql.exec('CREATE INDEX IF NOT EXISTS host_failures_network ON host_failures (network, at)')
  }

  check(network, candidate, key, now = Date.now()) {
    const { sql } = this
    // No await between checking the window and recording a failure.
    sql.exec('DELETE FROM host_failures WHERE at<=?', now - attemptWindow)
    const [row] = sql.exec(
      'SELECT at FROM host_failures WHERE network=? ORDER BY at DESC LIMIT 1 OFFSET ?',
      network,
      maxFailures - 1,
    ).toArray()
    if (row) return { ok: false, retryAfter: Math.ceil((row.at + attemptWindow - now) / 1000) }
    if (hostMatches(candidate, key)) return { ok: true }
    sql.exec('INSERT INTO host_failures VALUES (?,?)', network, now)
    return { ok: false }
  }
}

export class PendingJoins {
  #pending = new Map()

  hasRoom(network) {
    if (this.#pending.size >= 48) return false
    let count = 0
    for (const attempt of this.#pending.values()) {
      if (attempt.network === network && ++count >= 12) return false
    }
    return true
  }

  track(socket, network, hostAllowed) {
    const deadline = Date.now() + joinTimeout
    const timer = setTimeout(() => this.reject(socket, 4008, 'Join timed out'), joinTimeout)
    this.#pending.set(socket, { network, hostAllowed, deadline, timer, joining: false })
  }

  begin(socket) {
    const attempt = this.#pending.get(socket)
    if (!attempt || attempt.joining || Date.now() >= attempt.deadline) return
    attempt.joining = true
    return attempt
  }

  complete(socket, attempt) {
    if (
      this.#pending.get(socket) !== attempt ||
      socket.readyState !== WebSocket.OPEN ||
      Date.now() >= attempt.deadline
    ) return false
    this.remove(socket)
    return true
  }

  reject(socket, code, reason) {
    this.remove(socket)
    if (socket.readyState === WebSocket.OPEN) socket.close(code, reason)
  }

  remove(socket) {
    const attempt = this.#pending.get(socket)
    if (!attempt) return
    clearTimeout(attempt.timer)
    this.#pending.delete(socket)
  }
}
