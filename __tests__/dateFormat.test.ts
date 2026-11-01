import {
  formatDate,
  formatDateTime,
  formatDaySectionTitle,
  formatDueDate,
  formatHomeHeader,
  formatShortDueDate,
} from '../src/lib/dateFormat';

// Pin "now" so same-year vs cross-year logic is deterministic.
// formatDate reads `new Date()` internally, so we mock the global Date constructor.
const CURRENT_YEAR = 2025;

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(`${CURRENT_YEAR}-06-15T12:00:00.000Z`));
});

afterAll(() => {
  jest.useRealTimers();
});

describe('formatDate', () => {
  it('formats a same-year date without the year', () => {
    // 3 March 2025
    const ts = new Date('2025-03-03T10:00:00.000Z').getTime();
    expect(formatDate(ts)).toBe('3 Μαρ');
  });

  it('formats a cross-year date including the year', () => {
    const ts = new Date('2023-11-21T10:00:00.000Z').getTime();
    expect(formatDate(ts)).toBe('21 Νοε 2023');
  });

  it('uses correct Greek month abbreviations for all 12 months', () => {
    const months = [
      'Ιαν', 'Φεβ', 'Μαρ', 'Απρ', 'Μαΐ', 'Ιουν',
      'Ιουλ', 'Αυγ', 'Σεπ', 'Οκτ', 'Νοε', 'Δεκ',
    ];
    months.forEach((abbr, i) => {
      const ts = new Date(2023, i, 10).getTime(); // 2023 = cross-year
      expect(formatDate(ts)).toContain(abbr);
    });
  });
});

describe('formatDateTime', () => {
  it('formats hour and minute with zero-padding', () => {
    // 5 May 2025 09:04 local
    const ts = new Date(2025, 4, 5, 9, 4).getTime();
    expect(formatDateTime(ts)).toMatch(/09:04/);
  });

  it('includes day and Greek month abbreviation', () => {
    const ts = new Date(2025, 5, 1, 14, 30).getTime(); // 1 June
    const result = formatDateTime(ts);
    expect(result).toContain('1 Ιουν');
    expect(result).toContain('14:30');
  });

  it('never includes the year', () => {
    const ts = new Date(2019, 0, 1, 8, 0).getTime();
    expect(formatDateTime(ts)).not.toMatch(/\d{4}/);
  });
});

describe('formatDueDate', () => {
  it('formats a valid date as day + genitive month', () => {
    expect(formatDueDate('2025-09-15')).toBe('15 Σεπτεμβρίου');
  });

  it('strips the leading zero from a single-digit day', () => {
    expect(formatDueDate('2025-09-05')).toBe('5 Σεπτεμβρίου');
  });

  it('uses the correct genitive month name across quarters', () => {
    expect(formatDueDate('2025-01-10')).toBe('10 Ιανουαρίου');
    expect(formatDueDate('2025-04-10')).toBe('10 Απριλίου');
    expect(formatDueDate('2025-07-10')).toBe('10 Ιουλίου');
    expect(formatDueDate('2025-10-10')).toBe('10 Οκτωβρίου');
  });

  it('never includes the year', () => {
    expect(formatDueDate('2025-09-15')).not.toMatch(/2025/);
  });

  it('returns null for null, undefined, and empty input', () => {
    expect(formatDueDate(null)).toBeNull();
    expect(formatDueDate(undefined)).toBeNull();
    expect(formatDueDate('')).toBeNull();
  });

  it('returns null for a malformed date string', () => {
    expect(formatDueDate('15/09/2025')).toBeNull();
    expect(formatDueDate('2025-9-15')).toBeNull();
    expect(formatDueDate('not-a-date')).toBeNull();
  });

  it('returns null for an out-of-range month (13th month, or month 0)', () => {
    expect(formatDueDate('2025-13-01')).toBeNull();
    expect(formatDueDate('2025-00-01')).toBeNull();
  });

  it('does not throw on garbage input', () => {
    expect(() => formatDueDate('garbage')).not.toThrow();
  });
});

describe('formatHomeHeader', () => {
  it.each([
    [new Date(2026, 10, 1, 12), 'Κυριακή', '1 Νοεμβρίου'],
    [new Date(2026, 10, 2, 12), 'Δευτέρα', '2 Νοεμβρίου'],
    [new Date(2026, 10, 3, 12), 'Τρίτη', '3 Νοεμβρίου'],
    [new Date(2026, 10, 4, 12), 'Τετάρτη', '4 Νοεμβρίου'],
    [new Date(2026, 10, 5, 12), 'Πέμπτη', '5 Νοεμβρίου'],
    [new Date(2026, 10, 6, 12), 'Παρασκευή', '6 Νοεμβρίου'],
    [new Date(2026, 10, 7, 12), 'Σάββατο', '7 Νοεμβρίου'],
  ])('%s', (now, weekday, date) => {
    expect(formatHomeHeader(now)).toEqual({ weekday, date });
  });

  it('uses the local calendar date at both ends of the day', () => {
    expect(formatHomeHeader(new Date(2026, 11, 31, 0, 0))).toEqual({
      weekday: 'Πέμπτη',
      date: '31 Δεκεμβρίου',
    });
    expect(formatHomeHeader(new Date(2026, 11, 31, 23, 59))).toEqual({
      weekday: 'Πέμπτη',
      date: '31 Δεκεμβρίου',
    });
  });
});

describe('formatDaySectionTitle', () => {
  it.each([
    ['2026-11-01', 'Κυριακή 1 Νοεμβρίου'],
    ['2026-11-02', 'Δευτέρα 2 Νοεμβρίου'],
    ['2026-11-03', 'Τρίτη 3 Νοεμβρίου'],
    ['2026-11-04', 'Τετάρτη 4 Νοεμβρίου'],
    ['2026-11-05', 'Πέμπτη 5 Νοεμβρίου'],
    ['2026-11-06', 'Παρασκευή 6 Νοεμβρίου'],
    ['2026-11-07', 'Σάββατο 7 Νοεμβρίου'],
    ['2026-01-31', 'Σάββατο 31 Ιανουαρίου'],
    ['2026-02-28', 'Σάββατο 28 Φεβρουαρίου'],
    ['2028-02-29', 'Τρίτη 29 Φεβρουαρίου'],
    ['2026-12-31', 'Πέμπτη 31 Δεκεμβρίου'],
    ['2027-01-01', 'Παρασκευή 1 Ιανουαρίου'],
  ])('%s gives %s', (dateKey, title) => {
    expect(formatDaySectionTitle(dateKey)).toBe(title);
  });

  it('returns a malformed key unchanged', () => {
    expect(formatDaySectionTitle('garbage')).toBe('garbage');
  });
});

describe('formatShortDueDate', () => {
  const now = new Date(2026, 10, 3, 12);

  it('leaves out the year when it matches now', () => {
    expect(formatShortDueDate('2026-11-04', now)).toBe('4 Νοε');
  });

  it("includes the year when it differs from now, whatever the system clock says", () => {
    expect(formatShortDueDate('2027-01-02', now)).toBe('2 Ιαν 2027');
    expect(formatShortDueDate('2025-12-31', now)).toBe('31 Δεκ 2025');
  });

  it('returns a malformed key unchanged', () => {
    expect(formatShortDueDate('garbage', now)).toBe('garbage');
    expect(formatShortDueDate('2026-13-01', now)).toBe('2026-13-01');
  });
});
