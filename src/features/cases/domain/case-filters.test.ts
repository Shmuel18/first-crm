import { describe, expect, it } from 'vitest';

import {
  distinctCaseValues,
  filterCases,
  filterCasesByQuery,
  parseCaseView,
  parseDashboardFilters,
  type DashboardFilters,
} from './case-filters';

import type { CaseWithRelations } from '../types';

type BankLink = { deleted_at: string | null; bank: { id: string } | null };
type TestCase = {
  assigned_advisor_id: string | null;
  case_associated_advisors: Array<{ advisor_id: string }>;
  status: { id: string; key: string } | null;
  case_banks: BankLink[];
  target_date: string | null;
  case_number: string | null;
  referrer_name: string | null;
  insurance_agent_name: string | null;
  case_borrowers: Array<{
    is_primary: boolean;
    borrower: {
      first_name: string | null;
      last_name: string | null;
      national_id?: string | null;
      phone?: string | null;
      landline_phone?: string | null;
    } | null;
  }>;
};

// Minimal fixture: filterCases only reads the fields below. Cast through
// unknown so the test doesn't have to satisfy the full CaseWithRelations shape.
function makeCase(o: Partial<TestCase> = {}): CaseWithRelations {
  return {
    assigned_advisor_id: o.assigned_advisor_id ?? null,
    case_associated_advisors: o.case_associated_advisors ?? [],
    status: o.status ?? { id: 'open', key: 'open' },
    case_banks: o.case_banks ?? [],
    target_date: o.target_date ?? null,
    case_number: o.case_number ?? null,
    referrer_name: o.referrer_name ?? null,
    insurance_agent_name: o.insurance_agent_name ?? null,
    case_borrowers: o.case_borrowers ?? [],
  } as unknown as CaseWithRelations;
}

const NO_FILTERS: DashboardFilters = {
  advisor: [],
  stage: [],
  bank: [],
  referrer: [],
  insuranceAgent: [],
  targetDate: [],
};

describe('parseCaseView', () => {
  it('defaults to active for missing or unknown values', () => {
    expect(parseCaseView({})).toBe('active');
    expect(parseCaseView({ view: 'nonsense' })).toBe('active');
  });

  it('reads archive and leads', () => {
    expect(parseCaseView({ view: 'archive' })).toBe('archive');
    expect(parseCaseView({ view: 'leads' })).toBe('leads');
  });
});

describe('parseDashboardFilters', () => {
  it('uses safe defaults', () => {
    expect(parseDashboardFilters({})).toEqual(NO_FILTERS);
  });

  it('reads a single legacy value as a one-item list', () => {
    expect(parseDashboardFilters({ advisor: 'a1' })).toEqual({
      ...NO_FILTERS,
      advisor: ['a1'],
    });
  });

  it('reads the comma-joined list the multi-select pickers write', () => {
    expect(parseDashboardFilters({ stage: 's1,s2' }).stage).toEqual(['s1', 's2']);
  });

  it('reads a repeated param as well', () => {
    expect(parseDashboardFilters({ stage: ['s1', 's2'] }).stage).toEqual(['s1', 's2']);
  });

  it('keeps only known target-date states', () => {
    expect(parseDashboardFilters({ targetDate: 'week,nonsense,none' }).targetDate).toEqual([
      'week',
      'none',
    ]);
  });
});

describe('filterCases', () => {
  it('returns every case when no filters are active', () => {
    const cases = [makeCase(), makeCase()];
    expect(filterCases(cases, NO_FILTERS)).toHaveLength(2);
  });

  it('filters by insurance agent on an exact name match', () => {
    const withAgent = makeCase({ insurance_agent_name: 'משה לוי' });
    const otherAgent = makeCase({ insurance_agent_name: 'דנה כהן' });
    const noAgent = makeCase();
    const cases = [withAgent, otherAgent, noAgent];
    expect(filterCases(cases, { ...NO_FILTERS, insuranceAgent: ['משה לוי'] })).toEqual([withAgent]);
    // A partial name is not a match — the picker only offers whole values.
    expect(filterCases(cases, { ...NO_FILTERS, insuranceAgent: ['משה'] })).toEqual([]);
  });

  it('combines the insurance-agent filter with the referrer filter', () => {
    const both = makeCase({ insurance_agent_name: 'משה לוי', referrer_name: 'יוסי' });
    const agentOnly = makeCase({ insurance_agent_name: 'משה לוי' });
    expect(
      filterCases([both, agentOnly], {
        ...NO_FILTERS,
        insuranceAgent: ['משה לוי'],
        referrer: ['יוסי'],
      }),
    ).toEqual([both]);
  });

  it('filters by advisor — responsible or associated', () => {
    const a = makeCase({ assigned_advisor_id: 'a1' });
    const b = makeCase({ assigned_advisor_id: 'a2' });
    // c is responsible=a2 but associates a1 — selecting a1 must include it.
    const c = makeCase({
      assigned_advisor_id: 'a2',
      case_associated_advisors: [{ advisor_id: 'a1' }],
    });
    expect(filterCases([a, b, c], { ...NO_FILTERS, advisor: ['a1'] })).toEqual([a, c]);
  });

  it('filters by stage (status id)', () => {
    const a = makeCase({ status: { id: 's1', key: 'open' } });
    const b = makeCase({ status: { id: 's2', key: 'open' } });
    expect(filterCases([a, b], { ...NO_FILTERS, stage: ['s2'] })).toEqual([b]);
  });

  it('unions several ticked stages', () => {
    const a = makeCase({ status: { id: 's1', key: 'open' } });
    const b = makeCase({ status: { id: 's2', key: 'open' } });
    const c = makeCase({ status: { id: 's3', key: 'open' } });
    // Kaufman's ask: "everything except 'in review' and 'done'" — tick the rest.
    expect(filterCases([a, b, c], { ...NO_FILTERS, stage: ['s1', 's3'] })).toEqual([a, c]);
  });

  it('unions several ticked advisors, responsible or associated', () => {
    const a = makeCase({ assigned_advisor_id: 'a1' });
    const b = makeCase({ assigned_advisor_id: 'a2' });
    const c = makeCase({
      assigned_advisor_id: 'a3',
      case_associated_advisors: [{ advisor_id: 'a2' }],
    });
    expect(filterCases([a, b, c], { ...NO_FILTERS, advisor: ['a1', 'a2'] })).toEqual([a, b, c]);
  });

  it('ANDs across filters while ORing inside one', () => {
    const match = makeCase({ status: { id: 's1', key: 'open' }, assigned_advisor_id: 'a1' });
    const wrongAdvisor = makeCase({ status: { id: 's2', key: 'open' }, assigned_advisor_id: 'a9' });
    expect(
      filterCases([match, wrongAdvisor], {
        ...NO_FILTERS,
        stage: ['s1', 's2'],
        advisor: ['a1'],
      }),
    ).toEqual([match]);
  });

  it('matches a bank only through non-deleted links', () => {
    const active = makeCase({ case_banks: [{ deleted_at: null, bank: { id: 'bank1' } }] });
    const removed = makeCase({
      case_banks: [{ deleted_at: '2026-01-01', bank: { id: 'bank1' } }],
    });
    expect(filterCases([active, removed], { ...NO_FILTERS, bank: ['bank1'] })).toEqual([active]);
  });

  it('filters by manual target date state', () => {
    const overdue = makeCase({ target_date: '2026-05-01' });
    const soon = makeCase({ target_date: '2026-05-31' });
    const none = makeCase();
    const now = new Date('2026-05-29T12:00:00');
    expect(
      filterCases([overdue, soon, none], { ...NO_FILTERS, targetDate: ['week'] }, now),
    ).toEqual([soon]);
  });

  it('unions several target-date states', () => {
    const overdue = makeCase({ target_date: '2026-05-01' });
    const soon = makeCase({ target_date: '2026-05-31' });
    const none = makeCase();
    const now = new Date('2026-05-29T12:00:00');
    expect(
      filterCases([overdue, soon, none], { ...NO_FILTERS, targetDate: ['overdue', 'none'] }, now),
    ).toEqual([overdue, none]);
  });
});

describe('filterCasesByQuery', () => {
  const caseWithPhone = makeCase({
    case_number: 'C-101',
    case_borrowers: [
      {
        is_primary: true,
        borrower: {
          first_name: 'Dana',
          last_name: 'Levi',
          national_id: '123456789',
          phone: '0501234567',
          landline_phone: '025551111',
        },
      },
    ],
  });
  const other = makeCase({
    case_number: 'C-202',
    case_borrowers: [
      {
        is_primary: true,
        borrower: {
          first_name: 'Moshe',
          last_name: 'Cohen',
          phone: '0527654321',
        },
      },
    ],
  });

  it('matches a co-borrower by name (either order) and ID, not only the primary', () => {
    const couple = makeCase({
      case_number: 'C-303',
      case_borrowers: [
        { is_primary: true, borrower: { first_name: 'Avi', last_name: 'Katz', national_id: '111111118' } },
        { is_primary: false, borrower: { first_name: 'Rina', last_name: 'Shapira', national_id: '222222226' } },
      ],
    });
    expect(filterCasesByQuery([couple, other], 'rina')).toEqual([couple]);
    expect(filterCasesByQuery([couple, other], 'Shapira Rina')).toEqual([couple]);
    expect(filterCasesByQuery([couple, other], 'Rina Shapira')).toEqual([couple]);
    expect(filterCasesByQuery([couple, other], '222222226')).toEqual([couple]);
  });

  it('keeps the existing text search behavior', () => {
    expect(filterCasesByQuery([caseWithPhone, other], 'Dana')).toEqual([caseWithPhone]);
    expect(filterCasesByQuery([caseWithPhone, other], '123456789')).toEqual([caseWithPhone]);
    expect(filterCasesByQuery([caseWithPhone, other], 'C-202')).toEqual([other]);
  });

  it('matches borrower mobile and landline phones regardless of punctuation', () => {
    expect(filterCasesByQuery([caseWithPhone, other], '050-123-4567')).toEqual([caseWithPhone]);
    expect(filterCasesByQuery([caseWithPhone, other], '501234')).toEqual([caseWithPhone]);
    expect(filterCasesByQuery([caseWithPhone, other], '02 555 1111')).toEqual([caseWithPhone]);
  });

  it('matches Israeli +972 phone queries against canonical 05 numbers', () => {
    expect(filterCasesByQuery([caseWithPhone, other], '+972-50-123-4567')).toEqual([
      caseWithPhone,
    ]);
  });
});

describe('distinctCaseValues', () => {
  it('dedupes, drops blanks, and sorts in Hebrew', () => {
    const cases = [
      makeCase({ insurance_agent_name: 'משה לוי' }),
      makeCase({ insurance_agent_name: 'דנה כהן' }),
      makeCase({ insurance_agent_name: 'משה לוי' }),
      makeCase({ insurance_agent_name: '   ' }),
      makeCase(),
    ];
    expect(distinctCaseValues(cases, (c) => c.insurance_agent_name)).toEqual([
      'דנה כהן',
      'משה לוי',
    ]);
  });

  it('returns an empty list when nothing is filled in', () => {
    expect(distinctCaseValues([makeCase(), makeCase()], (c) => c.referrer_name)).toEqual([]);
  });
});
