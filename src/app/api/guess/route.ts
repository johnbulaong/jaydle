import { NextRequest, NextResponse } from 'next/server';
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

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    cellIndex?: number;
    playerId?: string;
  };

  const { cellIndex, playerId } = body;
  if (
    typeof cellIndex !== 'number' ||
    !Number.isInteger(cellIndex) ||
    cellIndex < 0 ||
    cellIndex > 8 ||
    typeof playerId !== 'string' ||
    !playerId.trim()
  ) {
    return NextResponse.json({ error: 'Invalid guess payload' }, { status: 400 });
  }

  const grid = (await getOrCreateDailyGrid()) as unknown as Record<string, unknown>;
  const rows = (grid.rowCriteria ?? grid.row_criteria ?? grid.rows) as Record<string, unknown>[];
  const cols = (grid.colCriteria ?? grid.col_criteria ?? grid.cols) as Record<string, unknown>[];
  const gridDate = String(grid.gridDate ?? grid.grid_date);

  const row = rows[Math.floor(cellIndex / 3)];
  const col = cols[cellIndex % 3];
  const rowClause = getClause(row);
  const colClause = getClause(col);

  const matches = await sql.query(
    `
    SELECT p.player_id, p.full_name, p.tor_years, p.popularity_weight
    FROM players p
    WHERE p.player_id = $1
      AND (${rowClause})
      AND (${colClause})
    LIMIT 1
    `,
    [playerId],
  );

  if (matches.length === 0) {
    return NextResponse.json({ correct: false });
  }

  await sql`
    INSERT INTO cell_picks (grid_date, cell_index, player_id, pick_count)
    VALUES (${gridDate}, ${cellIndex}, ${playerId}, 1)
    ON CONFLICT (grid_date, cell_index, player_id)
    DO UPDATE SET pick_count = cell_picks.pick_count + 1
  `;

  const weight = Number(matches[0].popularity_weight ?? 1);
  const points = Math.max(10, Math.min(100, 101 - weight));

  return NextResponse.json({
    correct: true,
    player: {
      player_id: matches[0].player_id,
      full_name: matches[0].full_name,
      tor_years: matches[0].tor_years,
    },
    points,
  });
}
