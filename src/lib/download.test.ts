import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadCsv } from './download'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
})

describe('downloadCsv', () => {
  it('clicks a temporary download link for the CSV blob and releases its URL', () => {
    vi.useFakeTimers()
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:report')
    const revokeObjectURL = vi.fn<(url: string) => void>()
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    let linked = false
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      linked =
        this.isConnected &&
        this.download === 'energy-test.csv' &&
        this.href === 'blob:report' &&
        this.hidden === true
    })

    downloadCsv('energy-test.csv', 'date,kwh\r\n2025-01-01,2\r\n')

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = createObjectURL.mock.calls[0]?.[0]
    expect(blob?.type).toBe('text/csv;charset=utf-8')
    expect(blob?.size).toBeGreaterThan(0)
    expect(click).toHaveBeenCalledTimes(1)
    expect(linked).toBe(true)
    expect(document.querySelector('a')).toBeNull()
    expect(revokeObjectURL).not.toHaveBeenCalled()

    vi.runAllTimers()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:report')
  })
})
