/**
 * Finds SaaS tools that need attention within the next `windowDays` days,
 * or where seat utilisation is below 60%.
 *
 * @param {Array<object>} rows        Parsed rows from the SaaS register sheet.
 *   Each row must have: tool, renewal_date (ISO string or Date), seats (number),
 *   seats_used (number), billing_cadence, monthly_cost_eur, owner, category.
 * @param {Date|string}   today       Reference date (for testability).
 * @param {number}        windowDays  Flag renewals due within this many days (default 30).
 *
 * @returns {{ upcoming: Array<object>, waste: Array<object> }}
 *   upcoming — tools renewing within windowDays, sorted by renewal_date asc.
 *   waste    — tools where seats_used < 60% of seats (excluding single-seat tools).
 */
export function findUpcomingRenewals(rows, today, windowDays = 30) {
  const ref = typeof today === 'string' ? new Date(today) : new Date(today);
  // Strip time component so comparisons are day-accurate
  ref.setUTCHours(0, 0, 0, 0);
  const cutoff = new Date(ref);
  cutoff.setUTCDate(cutoff.getUTCDate() + windowDays);

  const upcoming = [];
  const waste = [];

  for (const row of rows) {
    if (!row.tool || !row.renewal_date) continue;

    const renewalDate = new Date(row.renewal_date);
    renewalDate.setUTCHours(0, 0, 0, 0);

    const daysUntilRenewal = Math.round(
      (renewalDate - ref) / (1000 * 60 * 60 * 24)
    );

    // Renewing today counts (daysUntilRenewal === 0)
    if (daysUntilRenewal >= 0 && renewalDate <= cutoff) {
      upcoming.push({ ...row, daysUntilRenewal });
    }

    // Waste: seats_used < 60% of seats, only meaningful when seats > 1
    const seats = Number(row.seats) || 0;
    const seatsUsed = Number(row.seats_used) || 0;
    if (seats > 1 && seatsUsed / seats < 0.6) {
      waste.push({
        ...row,
        seats,
        seatsUsed,
        utilisationPct: parseFloat(((seatsUsed / seats) * 100).toFixed(1)),
      });
    }
  }

  upcoming.sort((a, b) => new Date(a.renewal_date) - new Date(b.renewal_date));

  return { upcoming, waste };
}
