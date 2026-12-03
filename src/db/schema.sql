-- 1. Core Players Dimension Table
CREATE TABLE IF NOT EXISTS players (
  player_id VARCHAR(20) PRIMARY KEY,
  full_name TEXT NOT NULL,
  search_name TEXT NOT NULL,
  tor_years VARCHAR(20) NOT NULL,
  career_war NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  all_star_count INT NOT NULL DEFAULT 0,
  tor_games INT NOT NULL DEFAULT 0,
  career_games INT NOT NULL DEFAULT 0,
  popularity_weight INT NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_players_search_name ON players (search_name text_pattern_ops);

-- 2. Teams Played For (Normalized Franchise Codes)
CREATE TABLE IF NOT EXISTS player_teams (
  player_id VARCHAR(20) NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  team_id VARCHAR(5) NOT NULL,
  year_id INT NOT NULL,
  PRIMARY KEY (player_id, team_id, year_id)
);

CREATE INDEX IF NOT EXISTS idx_player_teams_team_id ON player_teams (team_id);

-- 3. Batting Season Facts
CREATE TABLE IF NOT EXISTS player_seasons_batting (
  player_id VARCHAR(20) NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  year_id INT NOT NULL,
  team_id VARCHAR(5) NOT NULL,
  g INT NOT NULL DEFAULT 0,
  ab INT NOT NULL DEFAULT 0,
  r INT NOT NULL DEFAULT 0,
  h INT NOT NULL DEFAULT 0,
  hr INT NOT NULL DEFAULT 0,
  rbi INT NOT NULL DEFAULT 0,
  sb INT NOT NULL DEFAULT 0,
  bb INT NOT NULL DEFAULT 0,
  so INT NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, year_id, team_id)
);

-- 4. Pitching Season Facts
CREATE TABLE IF NOT EXISTS player_seasons_pitching (
  player_id VARCHAR(20) NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  year_id INT NOT NULL,
  team_id VARCHAR(5) NOT NULL,
  g INT NOT NULL DEFAULT 0,
  gs INT NOT NULL DEFAULT 0,
  w INT NOT NULL DEFAULT 0,
  l INT NOT NULL DEFAULT 0,
  sv INT NOT NULL DEFAULT 0,
  ip_outs INT NOT NULL DEFAULT 0,
  h INT NOT NULL DEFAULT 0,
  er INT NOT NULL DEFAULT 0,
  so INT NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, year_id, team_id)
);

-- 5. Individual Awards (MVP, Cy Young, Gold Glove, etc. kept separate)
CREATE TABLE IF NOT EXISTS player_awards (
  id SERIAL PRIMARY KEY,
  player_id VARCHAR(20) NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  award_id TEXT NOT NULL,
  year_id INT NOT NULL,
  lg_id VARCHAR(5),
  UNIQUE (player_id, award_id, year_id)
);

CREATE INDEX IF NOT EXISTS idx_player_awards_award_id ON player_awards (award_id);

-- 6. Fielding Positions (Games played per position to filter 1-game cameos)
CREATE TABLE IF NOT EXISTS player_positions (
  player_id VARCHAR(20) NOT NULL REFERENCES players(player_id) ON DELETE CASCADE,
  pos VARCHAR(5) NOT NULL,
  career_games INT NOT NULL DEFAULT 0,
  tor_games INT NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, pos)
);

-- 7. Daily Grids (Shared 3x3 board for every player on a given date)
CREATE TABLE IF NOT EXISTS daily_grids (
  grid_date DATE PRIMARY KEY,
  row_criteria JSONB NOT NULL,
  col_criteria JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Live Cell Picks (Tracks real guesses on top of popularity_weight)
CREATE TABLE IF NOT EXISTS cell_picks (
  grid_date DATE NOT NULL REFERENCES daily_grids(grid_date) ON DELETE CASCADE,
  cell_index SMALLINT NOT NULL CHECK (cell_index BETWEEN 0 AND 8),
  player_id VARCHAR(20) NOT NULL REFERENCES players(player_id),
  pick_count INT NOT NULL DEFAULT 1,
  PRIMARY KEY (grid_date, cell_index, player_id)
);
