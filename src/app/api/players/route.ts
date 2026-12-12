import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/db';

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('q') ?? '';
  const q = raw.trim().toLowerCase();

  if (q.length < 2) {
    return NextResponse.json({ players: [] });
  }

  const players = await sql`
    SELECT player_id, full_name, tor_years
    FROM players
    WHERE search_name LIKE ${`${q}%`}
    ORDER BY popularity_weight DESC, career_war DESC
    LIMIT 10
  `;

  return NextResponse.json({ players });
}
