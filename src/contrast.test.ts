// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const rootStyles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
const comparisonStyles = readFileSync(new URL('./comparison.css', import.meta.url), 'utf8')

function token(styles: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`, 'i').exec(styles)

  if (match?.[1] === undefined) {
    throw new Error(`Missing hex colour token --${name}.`)
  }

  return match[1]
}

function relativeLuminance(hex: string): number {
  const linear = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const [red = 0, green = 0, blue = 0] = linear

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(first: string, second: string): number {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort(
    (a, b) => b - a,
  ) as [number, number]

  return (lighter + 0.05) / (darker + 0.05)
}

describe('non-text contrast', () => {
  it('keeps form control borders at 3:1 or more against both adjacent colours', () => {
    const controls = /\.tariff__field input,\s*\.periods__field input\s*\{([^}]+)\}/.exec(
      comparisonStyles,
    )?.[1]

    expect(controls).toContain('border: 1px solid var(--muted);')

    const border = token(rootStyles, 'muted')

    expect(contrast(border, token(rootStyles, 'paper'))).toBeGreaterThanOrEqual(3)
    expect(contrast(border, token(rootStyles, 'surface'))).toBeGreaterThanOrEqual(3)
  })
})
