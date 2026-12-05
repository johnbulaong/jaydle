import { describe, expect, it } from 'vitest';
import {
  AWARD_CRITERIA,
  POSITION_CRITERIA,
  TEAM_CRITERIA,
  areCriteriaCompatible,
  isBoardPlayable,
  rollDynamicStatCriteria,
  selectCandidateAxes,
} from './criteria';

describe('Criteria generation & compatibility', () => {
  it('generates all 29 opposing MLB teams via loop', () => {
    expect(TEAM_CRITERIA).toHaveLength(29);
    const nyy = TEAM_CRITERIA.find((t) => t.id === 'team_nyy');
    expect(nyy?.sqlCondition).toContain(`'NYA', 'NYY'`);
  });

  it('dynamically randomizes stat thresholds across rolls', () => {
    const seenHrIds = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const rolled = rollDynamicStatCriteria();
      const hrRule = rolled.find((r) => r.id.startsWith('bat_hr_'));
      if (hrRule) seenHrIds.add(hrRule.id);
    }
    expect(seenHrIds.size).toBeGreaterThan(1);
  });

  it('blocks pitcher vs hitter conflicts and DH vs Gold Glove', () => {
    const catcher = POSITION_CRITERIA.find((p) => p.id === 'pos_c')!;
    const dh = POSITION_CRITERIA.find((p) => p.id === 'pos_dh')!;
    const goldGlove = AWARD_CRITERIA.find((a) => a.id === 'award_gg')!;
    const pitcherRule = rollDynamicStatCriteria().find((r) => r.category === 'pitching')!;

    expect(areCriteriaCompatible(catcher, pitcherRule)).toBe(false);
    expect(areCriteriaCompatible(dh, goldGlove)).toBe(false);
  });

  it('generates valid 3x3 boards across 50 randomized rolls', () => {
    for (let i = 0; i < 50; i++) {
      const board = selectCandidateAxes();
      expect(board).not.toBeNull();
      if (!board) continue;

      for (const r of board.rows) {
        for (const c of board.cols) {
          expect(areCriteriaCompatible(r, c)).toBe(true);
        }
      }
    }
  });

  it('enforces minimum valid players and at least 1 recognizable star per cell', () => {
    const validBoard = Array.from({ length: 9 }, (_, cellIndex) => ({
      cellIndex,
      totalValid: 4,
      recognizableCount: 1,
    }));
    expect(isBoardPlayable(validBoard)).toBe(true);

    const obscureOnlyBoard = validBoard.map((cell, idx) =>
      idx === 4 ? { ...cell, recognizableCount: 0 } : cell
    );
    expect(isBoardPlayable(obscureOnlyBoard)).toBe(false);
  });
});
