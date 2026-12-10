# energy-dashboard

Household electricity data is easy to collect and hard to read. Bills arrive
monthly, meters record hourly, and the questions that matter sit in between:
what did last month cost, which days moved the total, and what happened on the
afternoon consumption doubled.

This project is a client-side dashboard for that data. It imports a consumption
file, shows daily and monthly series, compares two periods, and prices
everything with an editable tariff.

## Stack

TypeScript, React and Vite. The dataset stays local and there is no backend: a
static build keeps deployment simple and the data in the browser.

## Accessibility

The target is WCAG 2.2 AA. Chart controls are keyboard-operable, focus is
visible, every chart has a text or table equivalent, and automated checks run
in CI.

## License

MIT, see [LICENSE](LICENSE).
