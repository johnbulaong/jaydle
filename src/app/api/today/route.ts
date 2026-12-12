import { NextResponse } from 'next/server';
import { getOrCreateDailyGrid } from '@/lib/grid';

export async function GET() {
  const grid = await getOrCreateDailyGrid();
  return NextResponse.json(grid);
}
