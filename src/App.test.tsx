import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
})

function stubDownloads(): { filename: string; blob: Blob }[] {
  const saved: { filename: string; blob: Blob }[] = []
  const blobs = new Map<string, Blob>()
  URL.createObjectURL = vi.fn<(blob: Blob) => string>((blob) => {
    const url = `blob:report-${blobs.size + 1}`
    blobs.set(url, blob)
    return url
  })
  URL.revokeObjectURL = vi.fn<(url: string) => void>()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.href)
    if (blob !== undefined) saved.push({ filename: this.download, blob })
  })
  return saved
}

describe('App', () => {
  it('starts with the import controls', () => {
    render(<App />)

    screen.getByRole('heading', { name: 'Start with your meter data' })
    screen.getByLabelText('Choose a CSV file')
    screen.getByRole('button', { name: 'Load a sample year' })
  })

  it('loads the sample year and summarises it', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Load a sample year' }))

    await screen.findByRole('heading', { name: 'Sample year 2025' })
    const results = screen.getByRole('region', { name: 'Sample year 2025' })
    await waitFor(() => expect(document.activeElement).toBe(results))
    screen.getByText(/365 readings/)
    screen.getByRole('table', { name: 'Monthly totals' })
    screen.getByRole('rowheader', { name: 'January 2025' })
    screen.getByRole('rowheader', { name: 'December 2025' })
    screen.getByText(/Cost estimated at/)
  })

  it('draws the daily view with a keyboard-operable range', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Load a sample year' }))
    await screen.findByRole('heading', { name: 'Sample year 2025' })

    screen.getByRole('group', { name: 'Daily range' })
    screen.getByRole('img', { name: /daily consumption for the last 30 days/i })
    screen.getByText(/30 days with readings/)
    screen.getByText(/^Peak /)

    await user.click(screen.getByLabelText('Last 7 days'))
    screen.getByRole('img', { name: /daily consumption for the last 7 days/i })
    screen.getByText(/7 days with readings/)

    await user.click(screen.getByLabelText('Full range'))
    screen.getByRole('img', { name: /daily consumption for the full range/i })
    screen.getByText(/365 days with readings/)

    const table = screen.getByRole('table', { name: 'Daily values' })
    expect(within(table).getAllByRole('row')).toHaveLength(367)
  })

  it('downloads the monthly report with the dataset totals', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Load a sample year' }))
    await screen.findByRole('heading', { name: 'Sample year 2025' })

    const saved = stubDownloads()
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Download monthly CSV' }))
    vi.runAllTimers()

    expect(saved).toHaveLength(1)
    expect(saved[0]?.filename).toBe('energy-monthly.csv')
    expect(saved[0]?.blob.type).toBe('text/csv;charset=utf-8')
    const csv = await saved[0]?.blob.text()
    expect(csv).toContain(
      'month,days,days_with_readings,consumption_kwh,energy_cost_eur,standing_charge_eur,total_cost_eur\r\n',
    )
    expect(csv).toContain('2025-01,')
    expect(csv).toContain('TOTAL,365,365,3969.6,986.84256,119.72,1106.56256\r\n')
  })

  it('downloads the daily report for the selected range', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Load a sample year' }))
    await screen.findByRole('heading', { name: 'Sample year 2025' })

    const saved = stubDownloads()
    vi.useFakeTimers()
    const download = screen.getByRole('button', { name: 'Download daily CSV' })
    fireEvent.click(download)
    vi.runAllTimers()

    expect(saved[0]?.filename).toBe('energy-daily.csv')
    const last30 = await saved[0]?.blob.text()
    expect(last30).toContain(
      'date,readings,consumption_kwh,energy_cost_eur,standing_charge_eur,total_cost_eur\r\n2025-12-02,',
    )
    expect(last30?.trimEnd().split('\r\n')).toHaveLength(32)

    fireEvent.click(screen.getByLabelText('Full range'))
    fireEvent.click(download)
    vi.runAllTimers()

    expect(saved[1]?.filename).toBe('energy-daily.csv')
    const fullView = await saved[1]?.blob.text()
    expect(fullView).toContain(
      'date,readings,consumption_kwh,energy_cost_eur,standing_charge_eur,total_cost_eur\r\n2025-01-01,',
    )
    expect(fullView?.trimEnd().split('\r\n')).toHaveLength(367)
    expect(fullView).toContain('TOTAL,365,3969.6,986.84256,119.72,1106.56256\r\n')
  })

  it('returns to the import step when the dataset is cleared', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Load a sample year' }))
    await screen.findByRole('heading', { name: 'Sample year 2025' })

    await user.click(screen.getByRole('button', { name: 'Import another file' }))

    screen.getByRole('heading', { name: 'Start with your meter data' })
    const input = screen.getByLabelText('Choose a CSV file')
    await waitFor(() => expect(document.activeElement).toBe(input))
  })

  it('imports a valid file and moves focus to the result', async () => {
    const user = userEvent.setup()
    render(<App />)

    const file = new File(['timestamp,kwh\n2025-01-01,9\n2025-01-02,11\n'], 'readings.csv', {
      type: 'text/csv',
    })
    await user.upload(screen.getByLabelText('Choose a CSV file'), file)

    const results = await screen.findByRole('region', { name: 'readings.csv' })
    await waitFor(() => expect(document.activeElement).toBe(results))
    expect(screen.getAllByText('20.0 kWh')).toHaveLength(4)
    screen.getByRole('rowheader', { name: 'January 2025' })
    screen.getByRole('img', { name: /daily consumption for the last 30 days/i })

    const daily = screen.getByRole('table', { name: 'Daily values' })
    expect(within(daily).getAllByRole('row')).toHaveLength(4)
  })

  it('shows a specific error for an unusable file', async () => {
    render(<App />)

    const file = new File(['timestamp,kwh\n2025-01-01,oops\n'], 'bad.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText('Choose a CSV file'), { target: { files: [file] } })

    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(alert))
    expect(alert.textContent).toContain('bad.csv')
    expect(alert.textContent).toContain('"oops" is not a number')
  })

  it('rejects a file above the size limit before reading it', async () => {
    render(<App />)

    const file = new File([new Uint8Array(5_000_001)], 'huge.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText('Choose a CSV file'), { target: { files: [file] } })

    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(alert))
    expect(alert.textContent).toContain('huge.csv')
    expect(alert.textContent).toContain('5.0 MB')
    expect(alert.textContent).toContain('up to 5 MB')
  })

  it('reports a file that cannot be read as text', async () => {
    render(<App />)

    const file = new File(['timestamp,kwh\n2025-01-01,9\n'], 'unreadable.csv', { type: 'text/csv' })
    Object.defineProperty(file, 'text', { value: () => Promise.reject(new Error('read failed')) })
    fireEvent.change(screen.getByLabelText('Choose a CSV file'), { target: { files: [file] } })

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('unreadable.csv')
    expect(alert.textContent).toContain('could not be read as text')
  })

  it('cancels a pending import and ignores its result', async () => {
    const user = userEvent.setup()
    let release: (text: string) => void = () => {}
    const file = new File(['timestamp,kwh\n2025-01-01,9\n'], 'slow.csv', { type: 'text/csv' })
    Object.defineProperty(file, 'text', {
      value: () =>
        new Promise<string>((resolve) => {
          release = resolve
        }),
    })
    render(<App />)

    const input = screen.getByLabelText('Choose a CSV file')
    fireEvent.change(input, { target: { files: [file] } })

    const status = await screen.findByRole('status')
    expect(status.textContent).toContain('Reading slow.csv')
    await waitFor(() => expect(document.activeElement).toBe(status))

    await user.click(screen.getByRole('button', { name: 'Cancel import' }))
    screen.getByRole('heading', { name: 'Start with your meter data' })
    const inputAfterCancel = screen.getByLabelText('Choose a CSV file')
    await waitFor(() => expect(document.activeElement).toBe(inputAfterCancel))

    await act(async () => {
      release('timestamp,kwh\n2025-01-01,9\n')
      await Promise.resolve()
    })
    expect(screen.queryByRole('heading', { name: 'slow.csv' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('charges the standing charge on every day of a sparse daily window', async () => {
    const user = userEvent.setup()
    render(<App />)

    const file = new File(['timestamp,kwh\n2025-01-01,2\n2025-01-05,2\n'], 'sparse.csv', {
      type: 'text/csv',
    })
    await user.upload(screen.getByLabelText('Choose a CSV file'), file)
    await screen.findByRole('heading', { name: 'sparse.csv' })

    expect(screen.getByText('Estimated cost').nextElementSibling?.textContent).toBe('€2.63')
    screen.getByText(/2 of 5 days with readings/)
    screen.getByRole('img', { name: /2 of 5 days with readings/ })
    screen.getByText(/Days without readings keep their place/)

    const daily = screen.getByRole('table', { name: 'Daily values' })
    expect(within(daily).getAllByRole('row')).toHaveLength(7)
    expect(within(daily).getAllByText('No readings')).toHaveLength(3)

    const totalRow = within(daily).getByRole('rowheader', { name: 'Total' }).closest('tr')
    expect(
      within(totalRow as HTMLElement)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['4.0 kWh', '€2.63'])
  })

  it('explains unusual days against their monthly baseline', async () => {
    const user = userEvent.setup()
    render(<App />)

    const file = new File(
      [
        'timestamp,kwh\n',
        '2025-01-01,10\n',
        '2025-01-02,10\n',
        '2025-01-03,10\n',
        '2025-01-04,20\n',
        '2025-01-05,4\n',
      ],
      'anomalies.csv',
      { type: 'text/csv' },
    )
    await user.upload(screen.getByLabelText('Choose a CSV file'), file)
    await screen.findByRole('heading', { name: 'anomalies.csv' })

    const daily = screen.getByRole('region', { name: 'Daily consumption' })
    within(daily).getByRole('heading', { name: 'Anomaly notes' })
    within(daily).getByText(/at least a third above or below the median/)
    within(daily).getByText('2 days stand out in this range.')
    expect(
      within(daily)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      '4 Jan 2025: 20.0 kWh, 100.0% above the January 2025 baseline of 10.0 kWh.',
      '5 Jan 2025: 4.0 kWh, 60.0% below the January 2025 baseline of 10.0 kWh.',
    ])
  })

  it('shows anomaly notes only for the selected daily range', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Load a sample year' }))
    await screen.findByRole('heading', { name: 'Sample year 2025' })

    const daily = screen.getByRole('region', { name: 'Daily consumption' })
    within(daily).getByText('No unusual days in this range.')

    await user.click(screen.getByLabelText('Full range'))

    expect(within(daily).queryByText('No unusual days in this range.')).toBeNull()
    expect(within(daily).getByText('14 days stand out in this range.')).toBeTruthy()
    const notes = within(daily)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
      .join('\n')
    expect(notes).toContain('9 Jan 2025')
    expect(notes).toContain('January 2025 baseline')
    expect(notes).toContain('July 2025 baseline')
  })

  it('compares the latest 30 days with the 30 before them', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Load a sample year' }))
    await screen.findByRole('heading', { name: 'Sample year 2025' })

    const table = screen.getByRole('table', { name: 'Period comparison' })
    within(table).getByRole('columnheader', {
      name: /Previous period 2 Nov 2025 – 1 Dec 2025/,
    })
    within(table).getByRole('columnheader', {
      name: /Current period 2 Dec 2025 – 31 Dec 2025/,
    })
    within(table).getByRole('rowheader', { name: 'Consumption' })
    within(table).getByRole('rowheader', { name: 'Total cost' })
    expect(screen.getByLabelText<HTMLInputElement>('Previous start').value).toBe('2025-11-02')
    expect(screen.getByLabelText<HTMLInputElement>('Previous end').value).toBe('2025-12-01')
    expect(screen.getByLabelText<HTMLInputElement>('Current start').value).toBe('2025-12-02')
    expect(screen.getByLabelText<HTMLInputElement>('Current end').value).toBe('2025-12-31')
  })

  it('prices the comparison and summary with an edited tariff', async () => {
    const user = userEvent.setup()
    render(<App />)

    const file = new File(['timestamp,kwh\n2025-01-01,10\n2025-01-02,20\n'], 'readings.csv', {
      type: 'text/csv',
    })
    await user.upload(screen.getByLabelText('Choose a CSV file'), file)
    await screen.findByRole('heading', { name: 'readings.csv' })

    const defaultTable = screen.getByRole('table', { name: 'Period comparison' })
    const defaultTotal = within(defaultTable)
      .getByRole('rowheader', { name: 'Total cost' })
      .closest('tr')
    expect(
      within(defaultTotal as HTMLElement)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['€2.81', '€5.30', '+€2.49 (+88.3%)'])

    await user.clear(screen.getByLabelText('Energy rate (€ per kWh)'))
    await user.type(screen.getByLabelText('Energy rate (€ per kWh)'), '0.25')
    await user.clear(screen.getByLabelText('Standing charge (€ per day)'))
    await user.type(screen.getByLabelText('Standing charge (€ per day)'), '1')
    await user.click(screen.getByRole('button', { name: 'Apply tariff' }))

    screen.getByText(/Cost estimated at €0.25 per kWh plus €1\.00/)
    expect(screen.getByText('Estimated cost').nextElementSibling?.textContent).toBe('€9.50')

    const updatedTable = screen.getByRole('table', { name: 'Period comparison' })
    const updatedTotal = within(updatedTable)
      .getByRole('rowheader', { name: 'Total cost' })
      .closest('tr')
    expect(
      within(updatedTotal as HTMLElement)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['€3.50', '€6.00', '+€2.50 (+71.4%)'])
  })

  it('keeps the current tariff when the draft is invalid', async () => {
    const user = userEvent.setup()
    render(<App />)

    const file = new File(['timestamp,kwh\n2025-01-01,10\n2025-01-02,20\n'], 'readings.csv', {
      type: 'text/csv',
    })
    await user.upload(screen.getByLabelText('Choose a CSV file'), file)
    await screen.findByRole('heading', { name: 'readings.csv' })

    const energy = screen.getByLabelText('Energy rate (€ per kWh)')
    await user.clear(energy)
    await user.click(screen.getByRole('button', { name: 'Apply tariff' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('energy rate')
    expect(energy.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Estimated cost').nextElementSibling?.textContent).toBe('€8.11')
  })

  it('rejects out-of-range or over-precise tariff drafts and keeps the current cost', async () => {
    const user = userEvent.setup()
    render(<App />)

    const file = new File(['timestamp,kwh\n2025-01-01,10\n2025-01-02,20\n'], 'readings.csv', {
      type: 'text/csv',
    })
    await user.upload(screen.getByLabelText('Choose a CSV file'), file)
    await screen.findByRole('heading', { name: 'readings.csv' })

    const energy = screen.getByLabelText<HTMLInputElement>('Energy rate (€ per kWh)')
    const standing = screen.getByLabelText<HTMLInputElement>('Standing charge (€ per day)')
    expect(energy.max).toBe('10')
    expect(standing.max).toBe('10')

    for (const invalid of ['10.0001', '0.12345', '1e1']) {
      fireEvent.change(energy, { target: { value: invalid } })
      await user.click(screen.getByRole('button', { name: 'Apply tariff' }))

      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toBe(
        'Enter an energy rate from 0 to 10 with up to 4 decimal places.',
      )
      expect(energy.getAttribute('aria-invalid')).toBe('true')
      expect(standing.getAttribute('aria-invalid')).toBeNull()
      expect(screen.getByText('Estimated cost').nextElementSibling?.textContent).toBe('€8.11')
    }
  })

  it('validates edited periods before replacing the comparison', async () => {
    const user = userEvent.setup()
    render(<App />)

    const file = new File(
      ['timestamp,kwh\n2025-01-01,10\n2025-01-02,20\n2025-01-03,30\n2025-01-04,40\n'],
      'four-days.csv',
      { type: 'text/csv' },
    )
    await user.upload(screen.getByLabelText('Choose a CSV file'), file)
    await screen.findByRole('heading', { name: 'four-days.csv' })

    within(screen.getByRole('table', { name: 'Period comparison' })).getByRole(
      'columnheader',
      { name: /Current period 3 Jan 2025 – 4 Jan 2025/ },
    )

    fireEvent.change(screen.getByLabelText('Current start'), {
      target: { value: '2025-01-05' },
    })
    await user.click(screen.getByRole('button', { name: 'Compare' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('current period ends before it starts')
    expect(screen.getByLabelText('Current start').getAttribute('aria-invalid')).toBe('true')
    within(screen.getByRole('table', { name: 'Period comparison' })).getByRole(
      'columnheader',
      { name: /Current period 3 Jan 2025 – 4 Jan 2025/ },
    )

    fireEvent.change(screen.getByLabelText('Current start'), {
      target: { value: '2025-01-03' },
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('Current start').getAttribute('aria-invalid')).toBeNull()

    fireEvent.change(screen.getByLabelText('Previous end'), {
      target: { value: '2025-01-01' },
    })
    await user.click(screen.getByRole('button', { name: 'Compare' }))

    expect(screen.queryByRole('alert')).toBeNull()
    const updated = screen.getByRole('table', { name: 'Period comparison' })
    within(updated).getByRole('columnheader', {
      name: /Previous period 1 Jan 2025 – 1 Jan 2025/,
    })
    const consumption = within(updated)
      .getByRole('rowheader', { name: 'Consumption' })
      .closest('tr')
    expect(
      within(consumption as HTMLElement)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['10.0 kWh', '70.0 kWh', '+60.0 kWh (+600.0%)'])
  })

  it('rejects a reversed or overlapping pair and keeps the last valid comparison', async () => {
    const user = userEvent.setup()
    render(<App />)

    const file = new File(
      ['timestamp,kwh\n2025-01-01,10\n2025-01-02,20\n2025-01-03,30\n2025-01-04,40\n'],
      'four-days.csv',
      { type: 'text/csv' },
    )
    await user.upload(screen.getByLabelText('Choose a CSV file'), file)
    await screen.findByRole('heading', { name: 'four-days.csv' })

    fireEvent.change(screen.getByLabelText('Previous start'), {
      target: { value: '2025-01-04' },
    })
    fireEvent.change(screen.getByLabelText('Previous end'), {
      target: { value: '2025-01-04' },
    })
    fireEvent.change(screen.getByLabelText('Current start'), {
      target: { value: '2025-01-03' },
    })
    fireEvent.change(screen.getByLabelText('Current end'), {
      target: { value: '2025-01-03' },
    })
    await user.click(screen.getByRole('button', { name: 'Compare' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(
      'previous period must end before the current period starts',
    )
    expect(screen.getByLabelText('Previous end').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('Current start').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('Previous start').getAttribute('aria-invalid')).toBeNull()
    const kept = screen.getByRole('table', { name: 'Period comparison' })
    within(kept).getByRole('columnheader', {
      name: /Previous period 1 Jan 2025 – 2 Jan 2025/,
    })
    within(kept).getByRole('columnheader', {
      name: /Current period 3 Jan 2025 – 4 Jan 2025/,
    })

    fireEvent.change(screen.getByLabelText('Previous start'), {
      target: { value: '2025-01-02' },
    })
    fireEvent.change(screen.getByLabelText('Previous end'), {
      target: { value: '2025-01-02' },
    })
    fireEvent.change(screen.getByLabelText('Current start'), {
      target: { value: '2025-01-03' },
    })
    fireEvent.change(screen.getByLabelText('Current end'), {
      target: { value: '2025-01-04' },
    })
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Compare' }))

    expect(screen.queryByRole('alert')).toBeNull()
    const updated = screen.getByRole('table', { name: 'Period comparison' })
    within(updated).getByRole('columnheader', {
      name: /Previous period 2 Jan 2025 – 2 Jan 2025/,
    })
    within(updated).getByRole('columnheader', {
      name: /Current period 3 Jan 2025 – 4 Jan 2025/,
    })

    fireEvent.change(screen.getByLabelText('Current start'), {
      target: { value: '2025-01-02' },
    })
    await user.click(screen.getByRole('button', { name: 'Compare' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'previous period must end before the current period starts',
    )
    within(screen.getByRole('table', { name: 'Period comparison' })).getByRole('columnheader', {
      name: /Current period 3 Jan 2025 – 4 Jan 2025/,
    })
  })
})
