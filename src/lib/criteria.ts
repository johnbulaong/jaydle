export type CriterionCategory =
  | 'team'
  | 'batting'
  | 'pitching'
  | 'position'
  | 'award';

export type ConflictTag =
  | 'pitcher_only'
  | 'hitter_only'
  | 'catcher_only'
  | 'infield_only'
  | 'outfield_only'
  | 'dh_only';

export interface Criterion {
  id: string;
  label: string;
  shortLabel: string;
  category: CriterionCategory;
  conflictTags: ConflictTag[];
  /** Correlated SQL predicate referencing outer alias `p.player_id`. */
  sqlCondition: string;
}

export interface CellValidationResult {
  cellIndex: number;
  totalValid: number;
  recognizableCount: number;
}

// 1. ALL 29 OPPOSING MLB FRANCHISES (Generated via loop)
const OPPOSING_TEAMS: [id: string, codes: string[], label: string, shortLabel: string][] = [
  ['ari', ['ARI'], 'Arizona Diamondbacks', 'ARI'],
  ['atl', ['ATL'], 'Atlanta Braves', 'ATL'],
  ['bal', ['BAL'], 'Baltimore Orioles', 'BAL'],
  ['bos', ['BOS'], 'Boston Red Sox', 'BOS'],
  ['chc', ['CHN', 'CHC'], 'Chicago Cubs', 'CHC'],
  ['chw', ['CHA', 'CHW'], 'Chicago White Sox', 'CHW'],
  ['cin', ['CIN'], 'Cincinnati Reds', 'CIN'],
  ['cle', ['CLE'], 'Cleveland Guardians', 'CLE'],
  ['col', ['COL'], 'Colorado Rockies', 'COL'],
  ['det', ['DET'], 'Detroit Tigers', 'DET'],
  ['hou', ['HOU'], 'Houston Astros', 'HOU'],
  ['kcr', ['KCA', 'KCR'], 'Kansas City Royals', 'KC'],
  ['laa', ['LAA', 'ANA', 'CAL'], 'Los Angeles Angels', 'LAA'],
  ['lad', ['LAN', 'LAD'], 'Los Angeles Dodgers', 'LAD'],
  ['mia', ['MIA', 'FLO'], 'Miami Marlins', 'MIA'],
  ['mil', ['MIL'], 'Milwaukee Brewers', 'MIL'],
  ['min', ['MIN'], 'Minnesota Twins', 'MIN'],
  ['nym', ['NYN', 'NYM'], 'New York Mets', 'NYM'],
  ['nyy', ['NYA', 'NYY'], 'New York Yankees', 'NYY'],
  ['oak', ['OAK', 'ATH'], 'Athletics', 'ATH'],
  ['phi', ['PHI'], 'Philadelphia Phillies', 'PHI'],
  ['pit', ['PIT'], 'Pittsburgh Pirates', 'PIT'],
  ['sdp', ['SDN', 'SDP'], 'San Diego Padres', 'SD'],
  ['sea', ['SEA'], 'Seattle Mariners', 'SEA'],
  ['sfg', ['SFN', 'SFG'], 'San Francisco Giants', 'SF'],
  ['stl', ['SLN', 'STL'], 'St. Louis Cardinals', 'STL'],
  ['tbr', ['TBA', 'TBR'], 'Tampa Bay Rays', 'TB'],
  ['tex', ['TEX'], 'Texas Rangers', 'TEX'],
  ['was', ['WAS', 'MON'], 'Washington Nationals / Expos', 'WSH/MON'],
];

export const TEAM_CRITERIA: Criterion[] = OPPOSING_TEAMS.map(
  ([id, codes, label, shortLabel]) => {
    const codeList = codes.map((c) => `'${c}'`).join(', ');
    return {
      id: `team_${id}`,
      label,
      shortLabel,
      category: 'team',
      conflictTags: [],
      sqlCondition: `EXISTS (SELECT 1 FROM player_teams pt WHERE pt.player_id = p.player_id AND pt.team_id IN (${codeList}))`,
    };
  }
);

// 2. POSITIONS (Min 10 TOR games to block 1-game blowouts/cameos)
const POSITIONS: [pos: string, label: string, tag: ConflictTag][] = [
  ['C', 'Catcher', 'catcher_only'],
  ['1B', 'First Base', 'infield_only'],
  ['2B', 'Second Base', 'infield_only'],
  ['3B', 'Third Base', 'infield_only'],
  ['SS', 'Shortstop', 'infield_only'],
  ['OF', 'Outfield', 'outfield_only'],
  ['DH', 'Designated Hitter', 'dh_only'],
];

export const POSITION_CRITERIA: Criterion[] = POSITIONS.map(([pos, label, tag]) => ({
  id: `pos_${pos.toLowerCase()}`,
  label: `${label} (10+ TOR G)`,
  shortLabel: pos,
  category: 'position',
  conflictTags: ['hitter_only', tag],
  sqlCondition: `EXISTS (SELECT 1 FROM player_positions pp WHERE pp.player_id = p.player_id AND pp.pos = '${pos}' AND pp.tor_games >= 10)`,
}));

// 3. DYNAMICALLY RANDOMIZED STAT THRESHOLDS
interface DynamicStatRule {
  idPrefix: string;
  table: 'player_seasons_batting' | 'player_seasons_pitching';
  column: string;
  unitLabel: string;
  shortUnit: string;
  category: 'batting' | 'pitching';
  conflictTags: ConflictTag[];
  thresholds: number[];
}

const DYNAMIC_STAT_RULES: DynamicStatRule[] = [
  {
    idPrefix: 'bat_hr',
    table: 'player_seasons_batting',
    column: 'hr',
    unitLabel: 'HR Season (TOR)',
    shortUnit: 'HR',
    category: 'batting',
    conflictTags: ['hitter_only'],
    thresholds: [20, 25, 30, 35, 40],
  },
  {
    idPrefix: 'bat_rbi',
    table: 'player_seasons_batting',
    column: 'rbi',
    unitLabel: 'RBI Season (TOR)',
    shortUnit: 'RBI',
    category: 'batting',
    conflictTags: ['hitter_only'],
    thresholds: [80, 90, 100, 110],
  },
  {
    idPrefix: 'bat_sb',
    table: 'player_seasons_batting',
    column: 'sb',
    unitLabel: 'SB Season (TOR)',
    shortUnit: 'SB',
    category: 'batting',
    conflictTags: ['hitter_only'],
    thresholds: [15, 20, 25, 30],
  },
  {
    idPrefix: 'bat_h',
    table: 'player_seasons_batting',
    column: 'h',
    unitLabel: 'Hit Season (TOR)',
    shortUnit: 'H',
    category: 'batting',
    conflictTags: ['hitter_only'],
    thresholds: [140, 150, 165, 180],
  },
  {
    idPrefix: 'pit_w',
    table: 'player_seasons_pitching',
    column: 'w',
    unitLabel: 'Win Season (TOR)',
    shortUnit: 'W',
    category: 'pitching',
    conflictTags: ['pitcher_only'],
    thresholds: [12, 15, 18, 20],
  },
  {
    idPrefix: 'pit_so',
    table: 'player_seasons_pitching',
    column: 'so',
    unitLabel: 'Strikeout Season (TOR)',
    shortUnit: 'K',
    category: 'pitching',
    conflictTags: ['pitcher_only'],
    thresholds: [130, 150, 175, 200],
  },
  {
    idPrefix: 'pit_sv',
    table: 'player_seasons_pitching',
    column: 'sv',
    unitLabel: 'Save Season (TOR)',
    shortUnit: 'SV',
    category: 'pitching',
    conflictTags: ['pitcher_only'],
    thresholds: [15, 20, 25, 30],
  },
];

export function rollDynamicStatCriteria(rng: () => number = Math.random): Criterion[] {
  return DYNAMIC_STAT_RULES.map((rule) => {
    const threshold = rule.thresholds[Math.floor(rng() * rule.thresholds.length)];
    return {
      id: `${rule.idPrefix}_${threshold}`,
      label: `${threshold}+ ${rule.unitLabel}`,
      shortLabel: `${threshold}+ ${rule.shortUnit}`,
      category: rule.category,
      conflictTags: rule.conflictTags,
      sqlCondition: `EXISTS (SELECT 1 FROM ${rule.table} s WHERE s.player_id = p.player_id AND s.team_id = 'TOR' AND s.${rule.column} >= ${threshold})`,
    };
  });
}

// 4. AWARDS & ACCOLADES
export const AWARD_CRITERIA: Criterion[] = [
  {
    id: 'award_allstar',
    label: 'MLB All-Star (Career)',
    shortLabel: 'All-Star',
    category: 'award',
    conflictTags: [],
    sqlCondition: `p.all_star_count >= 1`,
  },
  {
    id: 'award_gg',
    label: 'Gold Glove Winner (Career)',
    shortLabel: 'Gold Glove',
    category: 'award',
    conflictTags: ['dh_only'],
    sqlCondition: `EXISTS (SELECT 1 FROM player_awards pa WHERE pa.player_id = p.player_id AND pa.award_id = 'Gold Glove')`,
  },
  {
    id: 'award_ss',
    label: 'Silver Slugger Winner (Career)',
    shortLabel: 'Silver Slugger',
    category: 'award',
    conflictTags: ['pitcher_only'],
    sqlCondition: `EXISTS (SELECT 1 FROM player_awards pa WHERE pa.player_id = p.player_id AND pa.award_id = 'Silver Slugger')`,
  },
];

export function buildCriteriaPool(rng: () => number = Math.random): Criterion[] {
  return [
    ...TEAM_CRITERIA,
    ...POSITION_CRITERIA,
    ...rollDynamicStatCriteria(rng),
    ...AWARD_CRITERIA,
  ];
}

export function areCriteriaCompatible(a: Criterion, b: Criterion): boolean {
  if (a.id === b.id) return false;

  const tagsA = new Set(a.conflictTags);
  const tagsB = new Set(b.conflictTags);

  if (
    (tagsA.has('pitcher_only') && tagsB.has('hitter_only')) ||
    (tagsA.has('hitter_only') && tagsB.has('pitcher_only'))
  ) {
    return false;
  }

  for (const tag of tagsA) {
    if (tag !== 'hitter_only' && tag !== 'pitcher_only' && tagsB.has(tag)) {
      return false;
    }
  }

  return true;
}

export function selectCandidateAxes(
  rng: () => number = Math.random,
  maxTeams = 2
): { rows: Criterion[]; cols: Criterion[] } | null {
  const pool = buildCriteriaPool(rng);

  for (let attempt = 0; attempt < 25; attempt++) {
    const shuffled = [...pool].sort(() => rng() - 0.5);
    let totalTeams = 0;

    const rows: Criterion[] = [];
    for (const c of shuffled) {
      if (rows.length === 3) break;
      if (c.category === 'team' && totalTeams >= maxTeams) continue;
      rows.push(c);
      if (c.category === 'team') totalTeams += 1;
    }
    if (rows.length < 3) continue;

    const cols: Criterion[] = [];
    for (const c of shuffled) {
      if (cols.length === 3) break;
      if (rows.some((r) => r.id === c.id)) continue;
      if (c.category === 'team' && totalTeams >= maxTeams) continue;

      if (rows.every((r) => areCriteriaCompatible(r, c))) {
        cols.push(c);
        if (c.category === 'team') totalTeams += 1;
      }
    }

    if (cols.length === 3) return { rows, cols };
  }

  return null;
}

/**
 * Builds a single SQL query checking all 9 cells of a candidate 3x3 board.
 * Every cell must have at least `minValid` players AND at least 1 recognizable star
 * (`career_war >= 15` or `all_star_count >= 2`).
 */
export function buildBoardValidationQuery(
  rows: Criterion[],
  cols: Criterion[]
): string {
  const cellSelects: string[] = [];

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const cellIndex = r * 3 + c;
      const condA = rows[r].sqlCondition;
      const condB = cols[c].sqlCondition;

      cellSelects.push(`
        SELECT
          ${cellIndex} AS cell_index,
          COUNT(*)::int AS total_valid,
          COUNT(*) FILTER (WHERE p.career_war >= 15 OR p.all_star_count >= 2)::int AS recognizable_count
        FROM players p
        WHERE ${condA} AND ${condB}
      `);
    }
  }

  return cellSelects.join('\nUNION ALL\n') + '\nORDER BY cell_index ASC;';
}

/** Pure helper to verify query results against fairness guardrails. */
export function isBoardPlayable(
  results: CellValidationResult[],
  minValidPerCell = 3,
  minRecognizablePerCell = 1
): boolean {
  if (results.length !== 9) return false;
  return results.every(
    (cell) =>
      cell.totalValid >= minValidPerCell &&
      cell.recognizableCount >= minRecognizablePerCell
  );
}
