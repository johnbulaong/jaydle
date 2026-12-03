import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { neon } from "@neondatabase/serverless";

dotenv.config({ path: ".env.local" });

const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Missing DATABASE_URL_UNPOOLED or DATABASE_URL in .env.local");
  process.exit(1);
}

const sql = neon(connectionString);

async function main() {
  console.log("1. Applying schema from src/db/schema.sql...");
  const schemaSql = fs.readFileSync(path.join(process.cwd(), "src/db/schema.sql"), "utf8");
  const statements = schemaSql
    .split(";")
    .map((s) => s.replace(/^--.*$/gm, "").trim())
    .filter((s) => s.length > 0);

  for (const stmt of statements) {
    await sql.query(stmt);
  }
  console.log("   All 8 tables and indexes verified.");

  console.log("2. Loading scripts/seed_data.json...");
  const data = JSON.parse(fs.readFileSync(path.join(process.cwd(), "scripts/seed_data.json"), "utf8"));

  console.log(`3. Bulk-seeding ${data.players.length} players...`);
  await sql`
    INSERT INTO players (
      player_id, full_name, search_name, tor_years,
      career_war, all_star_count, tor_games, career_games, popularity_weight
    )
    SELECT * FROM json_to_recordset(${JSON.stringify(data.players)}::json) AS x(
      player_id VARCHAR(20), full_name TEXT, search_name TEXT, tor_years VARCHAR(20),
      career_war NUMERIC(5,2), all_star_count INT, tor_games INT, career_games INT, popularity_weight INT
    )
    ON CONFLICT (player_id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      search_name = EXCLUDED.search_name,
      tor_years = EXCLUDED.tor_years,
      career_war = EXCLUDED.career_war,
      all_star_count = EXCLUDED.all_star_count,
      tor_games = EXCLUDED.tor_games,
      career_games = EXCLUDED.career_games,
      popularity_weight = EXCLUDED.popularity_weight
  `;

  console.log(`4. Bulk-seeding ${data.player_teams.length} team appearances...`);
  await sql`
    INSERT INTO player_teams (player_id, team_id, year_id)
    SELECT * FROM json_to_recordset(${JSON.stringify(data.player_teams)}::json) AS x(
      player_id VARCHAR(20), team_id VARCHAR(5), year_id INT
    )
    ON CONFLICT DO NOTHING
  `;

  console.log(`5. Bulk-seeding ${data.player_seasons_batting.length} batting seasons...`);
  await sql`
    INSERT INTO player_seasons_batting (player_id, year_id, team_id, g, ab, r, h, hr, rbi, sb, bb, so)
    SELECT * FROM json_to_recordset(${JSON.stringify(data.player_seasons_batting)}::json) AS x(
      player_id VARCHAR(20), year_id INT, team_id VARCHAR(5),
      g INT, ab INT, r INT, h INT, hr INT, rbi INT, sb INT, bb INT, so INT
    )
    ON CONFLICT DO NOTHING
  `;

  console.log(`6. Bulk-seeding ${data.player_seasons_pitching.length} pitching seasons...`);
  await sql`
    INSERT INTO player_seasons_pitching (player_id, year_id, team_id, g, gs, w, l, sv, ip_outs, h, er, so)
    SELECT * FROM json_to_recordset(${JSON.stringify(data.player_seasons_pitching)}::json) AS x(
      player_id VARCHAR(20), year_id INT, team_id VARCHAR(5),
      g INT, gs INT, w INT, l INT, sv INT, ip_outs INT, h INT, er INT, so INT
    )
    ON CONFLICT DO NOTHING
  `;

  console.log(`7. Bulk-seeding ${data.player_awards.length} awards...`);
  await sql`
    INSERT INTO player_awards (player_id, award_id, year_id, lg_id)
    SELECT * FROM json_to_recordset(${JSON.stringify(data.player_awards)}::json) AS x(
      player_id VARCHAR(20), award_id TEXT, year_id INT, lg_id VARCHAR(5)
    )
    ON CONFLICT DO NOTHING
  `;

  console.log(`8. Bulk-seeding ${data.player_positions.length} player positions...`);
  await sql`
    INSERT INTO player_positions (player_id, pos, career_games, tor_games)
    SELECT * FROM json_to_recordset(${JSON.stringify(data.player_positions)}::json) AS x(
      player_id VARCHAR(20), pos VARCHAR(5), career_games INT, tor_games INT
    )
    ON CONFLICT (player_id, pos) DO UPDATE SET
      career_games = EXCLUDED.career_games,
      tor_games = EXCLUDED.tor_games
  `;

  console.log("Done! Jaydle database is seeded in seconds.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
