import { describe, it, expect } from 'vitest';
import { ROUTES } from './routes';
import { parseSize, parseTime } from './budget-schema';
import budgetFile from './budgets.json';

const budgets = budgetFile.routes as Record<string, { javascript: string; images: string; lcp: string }>;

describe('budget routes', () => {
  it('measures every budgeted route and budgets every measured one', () => {
    expect(ROUTES.map((route) => route.budgetKey).sort()).toEqual(Object.keys(budgets).sort());
  });

  it('has a parseable budget for the showcase and its widget', () => {
    for (const key of ['/hackathons/[slug]/showcase', '/embed/[slug]']) {
      expect(parseSize(budgets[key].javascript)).toBeGreaterThanOrEqual(0);
      expect(parseSize(budgets[key].images)).toBeGreaterThan(0);
      expect(parseTime(budgets[key].lcp)).toBeLessThanOrEqual(2500);
    }
  });

  it('keeps the widget a script-free document', () => {
    expect(parseSize(budgets['/embed/[slug]'].javascript)).toBe(0);
  });
});
