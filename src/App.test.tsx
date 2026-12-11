import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'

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
})
