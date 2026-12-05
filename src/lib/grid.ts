import { sql } from '../db';
import {
  Criterion,
  buildBoardValidationQuery,
  isBoardPlayable,
  selectCandidateAxes,
} from './criteria';

export interface DailyGrid {
  gridDate: string;
  rows: Criterion[];
  cols: Criterion[];
}

export function getTorontoDateString(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
}

export async function fetchExistingGrid(gridDate: string): Promise<DailyGrid | null> {
  const rows = await sql`
    SELECT grid_date::text, row_criteria, col_criteria
    FROM daily_grids
    WHERE grid_date = ${gridDate}
  `;

  if (rows.length === 0) return null;

  return {
    gridDate: rows[0].grid_date,
    rows: rows[0].row_criteria as Criterion[],
    cols: rows[0].col_criteria as Criterion[],
  };
}

export async function getOrCreateDailyGrid(
  gridDate: string = getTorontoDateString(),
  maxAttempts = 20
): Promise<DailyGrid> {
  const existing = await fetchExistingGrid(gridDate);
  if (existing) return existing;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const candidate = selectCandidateAxes();
    if (!candidate) continue;

    const query = buildBoardValidationQuery(candidate.rows, candidate.cols);
    const rawResults = await sql.query(query);

    const validationResults = rawResults.map((row) => ({
      cellIndex: Number(row.cell_index),
      totalValid: Number(row.total_valid),
      recognizableCount: Number(row.recognizable_count),
    }));

    if (isBoardPlayable(validationResults)) {
      await sql`
        INSERT INTO daily_grids (grid_date, row_criteria, col_criteria)
        VALUES (
          ${gridDate},
          ${JSON.stringify(candidate.rows)}::jsonb,
          ${JSON.stringify(candidate.cols)}::jsonb
        )
        ON CONFLICT (grid_date) DO NOTHING
      `;

      const saved = await fetchExistingGrid(gridDate);
      if (saved) return saved;
    }
  }

  throw new Error(`Failed to generate a playable grid after ${maxAttempts} attempts`);
}
