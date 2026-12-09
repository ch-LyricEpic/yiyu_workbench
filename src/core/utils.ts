import type { Tone, VideoPlatform } from './types'

export function uid(prefix = 'item'): string {
  const random = Math.random().toString(36).slice(2, 8)
  return `${prefix}-${Date.now().toString(36)}-${random}`
}

export function isEmoji(value: string): boolean {
  return /\p{Extended_Pictographic}/u.test(value)
}

export function initials(name: string): string {
  const clean = name.trim()
  if (!clean) return '·'
  const latin = clean.match(/[A-Za-z0-9]/g)
  if (latin && latin.length > 0) {
    const words = clean.split(/\s+/).filter(Boolean)
    if (words.length > 1) {
      return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase()
    }
    return clean.slice(0, 2).toUpperCase()
  }
  return clean.slice(0, 1)
}

export function safeHostname(url: string): string {
  try {
    const normalized = /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`
    return new URL(normalized).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

export function detectPlatform(url: string): VideoPlatform {
  const value = url.toLowerCase()
  if (value.includes('bilibili.com') || value.includes('b23.tv')) return 'bilibili'
  if (value.includes('youtube.com') || value.includes('youtu.be')) return 'youtube'
  return 'other'
}

export function normalizeUrl(input: string): string {
  const value = input.trim()
  if (!value) return ''
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value
  return `https://${value}`
}

export function toneFromString(value: string): Tone {
  const tones: Tone[] = ['blue', 'violet', 'teal', 'amber', 'rose', 'green', 'neutral']
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0
  }
  return tones[Math.abs(hash) % tones.length]
}

export function pluralCount(count: number, singular: string, plural = singular): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
