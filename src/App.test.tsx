import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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
    screen.getByText(/Cost estimated at/)
  })

  it('returns to the import step when the dataset is cleared', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Load a sample year' }))
    await screen.findByRole('heading', { name: 'Sample year 2025' })

    await user.click(screen.getByRole('button', { name: 'Import another file' }))

    screen.getByRole('heading', { name: 'Start with your meter data' })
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
