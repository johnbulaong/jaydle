import { NextResponse } from 'next/server';
import { sql } from '@/db';
import { getOrCreateDailyGrid } from '@/lib/grid';

function getClause(criterion: Record<string, unknown>): string {
  const clause =
    criterion.sqlWhere ??
    criterion.sqlCondition ??
    criterion.whereSql ??
    criterion.sql ??
    criterion.where;

  if (typeof clause !== 'string' || clause.trim().length === 0) {
    throw new Error('Criterion is missing its SQL predicate field');
  }
  return clause;
}

export async function GET() {
  const grid = (await getOrCreateDailyGrid()) as unknown as Record<string, unknown>;
  const rows = (grid.rowCriteria ?? grid.row_criteria ?? grid.rows) as Record<string, unknown>[];
  const cols = (grid.colCriteria ?? grid.col_criteria ?? grid.cols) as Record<string, unknown>[];

  const cells = await Promise.all(
    Array.from({ length: 9 }, async (_, cellIndex) => {
      const row = rows[Math.floor(cellIndex / 3)];
      const col = cols[cellIndex % 3];
      const rowClause = getClause(row);
      const colClause = getClause(col);

      const eligible = await sql.query(
        `
        SELECT p.player_id, p.full_name, p.tor_years
        FROM players p
        WHERE (${rowClause})
          AND (${colClause})
        ORDER BY p.popularity_weight DESC, p.career_war DESC
        LIMIT 12
        `,
        [],
      );

      const countRows = await sql.query(
        `
        SELECT COUNT(*)::int AS total
        FROM players p
        WHERE (${rowClause})
          AND (${colClause})
        `,
        [],
      );

      return {
        cellIndex,
        total: Number(countRows[0]?.total ?? eligible.length),
        players: eligible,
      };
    }),
  );

  return NextResponse.json({ cells });
}
