import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/platform/errors.js';
import { assertInstallationCode, defineSequence, nextNumber, rangeRemaining, registerSequence } from '../../src/platform/ranges.js';
import { exhaustNumbers, hubIdentity, makeEnv, shipIdentity } from '../helpers.js';

registerSequence('test_seq', 'SLN-TS', 'Test sequence');
const codeOf = (fn: () => unknown): string => { try { fn(); return 'NO_ERROR'; } catch (e) { return (e as AppError).code; } };

describe('installation-coded numbers (D78)', () => {
  it('numbers locally with the installation code and no hub range', () => {
    const { db } = makeEnv();
    expect(nextNumber(db, hubIdentity, 'test_seq')).toEqual({ value: 1, tag: 'SLN-TS-HQ-000001' });
    expect(nextNumber(db, hubIdentity, 'test_seq').tag).toBe('SLN-TS-HQ-000002');
    expect(rangeRemaining(db, hubIdentity, 'test_seq')).toBe(999_997);
  });

  it('cannot collide between installations, because the code is part of the number', () => {
    const { db } = makeEnv();
    expect(nextNumber(db, hubIdentity, 'test_seq').tag).toBe('SLN-TS-HQ-000001');
    expect(nextNumber(db, shipIdentity, 'test_seq').tag).toBe('SLN-TS-SHIP1-000001');
    expect(nextNumber(db, hubIdentity, 'test_seq').tag).toBe('SLN-TS-HQ-000002');
  });

  it('uses a prefix and width the hub defined as data in place of the default', () => {
    const { db, ctx } = makeEnv();
    defineSequence(ctx(hubIdentity), { code: 'test_seq', prefix: 'NAVY-TS', width: 4 });
    expect(nextNumber(db, hubIdentity, 'test_seq').tag).toBe('NAVY-TS-HQ-0001');
  });

  it('reports exhaustion when every number of the width is used, and unknown sequences', () => {
    const { db } = makeEnv();
    exhaustNumbers(db, hubIdentity.installationId, 'test_seq');
    expect(codeOf(() => nextNumber(db, hubIdentity, 'test_seq'))).toBe('RANGE_EXHAUSTED');
    expect(rangeRemaining(db, hubIdentity, 'test_seq')).toBe(0);
    expect(codeOf(() => nextNumber(db, hubIdentity, 'nope'))).toBe('DEPENDENCY_MISSING');
  });

  it('accepts only short plain installation codes', () => {
    for (const ok of ['HQ', 'NNC', 'UTH', 'P625', 'SHIP1']) expect(assertInstallationCode(ok)).toBe(ok);
    for (const bad of ['H', 'SHIP-A', 'TOOLONG', 'nnc', 'A B']) expect(codeOf(() => assertInstallationCode(bad))).toBe('VALIDATION_FAILED');
  });
});
