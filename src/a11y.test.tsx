import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import axe from 'axe-core'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'

// jsdom does not lay anything out, so axe cannot solve colour contrast here.
// The rest of the WCAG 2.2 A/AA rule set runs against the real DOM.
const axeOptions: axe.RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  rules: { 'color-contrast': { enabled: false } },
}

async function expectNoViolations(container: HTMLElement) {
  const { violations } = await axe.run(container, axeOptions)

  const summary = violations.map((violation) => {
    const nodes = violation.nodes.map((node) => node.target.join(' ')).join(', ')
    return `${violation.id} (${violation.impact}): ${violation.help} — ${nodes}`
  })

  expect(summary, summary.join('\n')).toEqual([])
}

describe('accessibility audit', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('has no violations on the import screen', async () => {
    const { container } = render(<App />)

    await expectNoViolations(container)
  })

  it('has no violations with the sample dashboard loaded', async () => {
    window.history.replaceState(null, '', '/?sample=1')
    const { container } = render(<App />)

    await screen.findByRole('table', { name: 'Monthly totals' })
    await expectNoViolations(container)
  })

  it('has no violations after a failed import', async () => {
    render(<App />)

    const file = new File(['timestamp,kwh\n2025-01-01,not-a-number\n'], 'broken.csv', {
      type: 'text/csv',
    })
    fireEvent.change(screen.getByLabelText('Choose a CSV file'), { target: { files: [file] } })

    await waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('alert'))
    await expectNoViolations(document.body)
  })
})
