'use client';

import { useEffect, useState } from 'react';

type CriterionView = {
  id?: string;
  label?: string;
  name?: string;
  title?: string;
};

type PlayerHit = {
  player_id: string;
  full_name: string;
  tor_years: string;
};

type SolvedCell = {
  player_id: string;
  full_name: string;
  tor_years: string;
};

function criterionLabel(c: CriterionView): string {
  return c.label ?? c.name ?? c.title ?? c.id ?? 'Criterion';
}

export default function HomePage() {
  const [gridDate, setGridDate] = useState('');
  const [rows, setRows] = useState<CriterionView[]>([]);
  const [cols, setCols] = useState<CriterionView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [guessesLeft, setGuessesLeft] = useState(9);
  const [solved, setSolved] = useState<Record<number, SolvedCell>>({});
  const [activeCell, setActiveCell] = useState<number | null>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlayerHit[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/today')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setGridDate(String(data.gridDate ?? data.grid_date ?? ''));
        setRows(data.rowCriteria ?? data.row_criteria ?? data.rows ?? []);
        setCols(data.colCriteria ?? data.col_criteria ?? data.cols ?? []);
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Failed to load grid'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (activeCell === null || query.trim().length < 2) {
      setResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/players?q=${encodeURIComponent(query.trim())}`, {
        signal: controller.signal,
      })
        .then((res) => res.json())
        .then((data) => setResults(data.players ?? []))
        .catch(() => {});
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeCell, query]);

  async function submitPick(player: PlayerHit) {
    if (activeCell === null || guessesLeft <= 0 || solved[activeCell]) return;

    const alreadyUsed = Object.values(solved).some((c) => c.player_id === player.player_id);
    if (alreadyUsed) {
      setStatusMessage(`${player.full_name} is already placed on the board.`);
      return;
    }

    const res = await fetch('/api/guess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cellIndex: activeCell, playerId: player.player_id }),
    });
    const data = await res.json();

    setGuessesLeft((prev) => Math.max(0, prev - 1));
    setQuery('');
    setResults([]);

    if (res.ok && data.correct) {
      setSolved((prev) => ({ ...prev, [activeCell]: data.player }));
      setStatusMessage(`Correct: ${player.full_name}`);
      setActiveCell(null);
    } else {
      setStatusMessage(data.error ?? `Miss: ${player.full_name} does not match both criteria.`);
    }
  }

  if (loading) {
    return <main className="min-h-screen bg-slate-950 p-8 text-slate-100">Loading Jaydle...</main>;
  }

  if (loadError) {
    return (
      <main className="min-h-screen bg-slate-950 p-8 text-rose-400">
        Failed to load daily grid: {loadError}
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex items-end justify-between border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-blue-400">Jaydle</h1>
            <p className="text-sm text-slate-400">{gridDate || 'Daily Blue Jays Grid'}</p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-slate-400">Guesses Left</p>
            <p className="text-2xl font-semibold">{guessesLeft}</p>
          </div>
        </header>

        <div className="grid grid-cols-4 gap-2">
          <div />
          {cols.map((col, idx) => (
            <div
              key={col.id ?? idx}
              className="flex min-h-16 items-center justify-center rounded-lg bg-slate-900 p-2 text-center text-xs font-semibold text-slate-200"
            >
              {criterionLabel(col)}
            </div>
          ))}

          {rows.map((row, rIdx) => (
            <div key={row.id ?? rIdx} className="contents">
              <div className="flex min-h-24 items-center justify-center rounded-lg bg-slate-900 p-2 text-center text-xs font-semibold text-slate-200">
                {criterionLabel(row)}
              </div>
              {cols.map((col, cIdx) => {
                const cellIndex = rIdx * 3 + cIdx;
                const cell = solved[cellIndex];
                const isSelected = activeCell === cellIndex;

                return (
                  <button
                    key={`${rIdx}-${col.id ?? cIdx}`}
                    type="button"
                    disabled={Boolean(cell) || guessesLeft === 0}
                    onClick={() => {
                      setActiveCell(cellIndex);
                      setStatusMessage(null);
                      setQuery('');
                      setResults([]);
                    }}
                    className={`flex min-h-24 flex-col items-center justify-center rounded-lg border p-2 text-center transition ${
                      cell
                        ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-100'
                        : isSelected
                          ? 'border-blue-400 bg-blue-950/50 text-white'
                          : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    {cell ? (
                      <>
                        <span className="text-xs font-semibold">{cell.full_name}</span>
                        <span className="mt-1 text-[11px] text-emerald-300">{cell.tor_years}</span>
                      </>
                    ) : (
                      <span className="text-xs">{isSelected ? 'Picking...' : '+ Guess'}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {statusMessage && (
          <p className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200">
            {statusMessage}
          </p>
        )}

        {activeCell !== null && guessesLeft > 0 && (
          <section className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-200">
                {criterionLabel(rows[Math.floor(activeCell / 3)])} +{' '}
                {criterionLabel(cols[activeCell % 3])}
              </p>
              <button
                type="button"
                onClick={() => setActiveCell(null)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                Close
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type a player name..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-400"
            />
            {results.length > 0 && (
              <ul className="divide-y divide-slate-800 overflow-hidden rounded-lg border border-slate-800">
                {results.map((player) => (
                  <li key={player.player_id}>
                    <button
                      type="button"
                      onClick={() => submitPick(player)}
                      className="flex w-full items-center justify-between bg-slate-950 px-3 py-2 text-left text-sm hover:bg-slate-800"
                    >
                      <span>{player.full_name}</span>
                      <span className="text-xs text-slate-400">{player.tor_years}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
