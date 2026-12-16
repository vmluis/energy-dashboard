// @vitest-environment node
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))

// Budgets are in gzipped bytes and cover the whole production output, so a new
// chunk or stylesheet is counted automatically.
const budgets = {
  js: 80_000,
  css: 5_000,
} as const

let outDir = ''
const sizes = { js: 0, css: 0 }

async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name)
      return entry.isDirectory() ? listFiles(fullPath) : [fullPath]
    }),
  )
  return files.flat()
}

async function gzippedBytes(files: string[]): Promise<number> {
  const compressed = await Promise.all(
    files.map(async (file) => gzipSync(await readFile(file)).length),
  )
  return compressed.reduce((total, size) => total + size, 0)
}

function formatBytes(bytes: number): string {
  return `${(bytes / 1000).toFixed(2)} kB`
}

function overBudgetMessage(label: string, actual: number, budget: number): string {
  return `Production ${label} is ${formatBytes(actual)} gzipped; the budget is ${formatBytes(budget)}.`
}

describe('bundle budget', () => {
  beforeAll(async () => {
    outDir = await mkdtemp(path.join(tmpdir(), 'energy-dashboard-bundle-'))
    // Vitest runs with NODE_ENV=test, which resolves React's development build.
    // Measure the production bundle instead, then restore the test environment.
    const previousNodeEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      await build({
        root: projectRoot,
        configFile: path.join(projectRoot, 'vite.config.ts'),
        logLevel: 'silent',
        build: { outDir, emptyOutDir: true },
      })
    } finally {
      if (previousNodeEnv === undefined) {
        delete process.env.NODE_ENV
      } else {
        process.env.NODE_ENV = previousNodeEnv
      }
    }

    const files = await listFiles(outDir)
    sizes.js = await gzippedBytes(files.filter((file) => /\.[cm]?js$/.test(file)))
    sizes.css = await gzippedBytes(files.filter((file) => file.endsWith('.css')))
  }, 30_000)

  afterAll(async () => {
    if (outDir) await rm(outDir, { recursive: true, force: true })
  })

  it('produces a script and a stylesheet to measure', () => {
    expect(sizes.js).toBeGreaterThan(0)
    expect(sizes.css).toBeGreaterThan(0)
  })

  it(`keeps gzipped JavaScript within ${formatBytes(budgets.js)}`, () => {
    expect(sizes.js, overBudgetMessage('JavaScript', sizes.js, budgets.js)).toBeLessThanOrEqual(
      budgets.js,
    )
  })

  it(`keeps gzipped CSS within ${formatBytes(budgets.css)}`, () => {
    expect(sizes.css, overBudgetMessage('CSS', sizes.css, budgets.css)).toBeLessThanOrEqual(
      budgets.css,
    )
  })
})
