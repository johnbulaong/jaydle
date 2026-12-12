import csv
import io
import json
import unicodedata
import urllib.request
from pathlib import Path

DATA_DIR = Path("scripts/data")
OUT_FILE = Path("scripts/seed_data.json")

FRANCHISE_MAP = {
    "ANA": "LAA",
    "CAL": "LAA",
    "MON": "WSN",
    "WAS": "WSN",
    "FLO": "MIA",
    "TBD": "TBR",
    "TBA": "TBR",
    "ML4": "MIL",
    "OAK": "ATH",
}

def map_franchise(team_id: str) -> str:
    code = team_id.strip().upper()
    return FRANCHISE_MAP.get(code, code)

def normalize_search(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(c for c in nfkd if not unicodedata.combining(c)).lower().strip()

def read_csv(filename: str):
    with open(DATA_DIR / filename, mode="r", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))

def to_int(val) -> int:
    try:
        return int(val) if val else 0
    except ValueError:
        return 0

def to_float(val) -> float:
    try:
        return float(val) if val and val not in ("NULL", "NA", "") else 0.0
    except ValueError:
        return 0.0

def fetch_bwar_by_bbref_id() -> dict[str, float]:
    war_totals: dict[str, float] = {}
    urls = [
        "https://www.baseball-reference.com/data/war_daily_bat.txt",
        "https://www.baseball-reference.com/data/war_daily_pitch.txt",
    ]
    for url in urls:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            text = resp.read().decode("utf-8", errors="replace")
            reader = csv.DictReader(io.StringIO(text))
            for row in reader:
                bbref_id = (row.get("player_ID") or "").strip()
                if bbref_id:
                    war_totals[bbref_id] = war_totals.get(bbref_id, 0.0) + to_float(row.get("WAR"))
    return war_totals

def main():
    print("1. Loading Lahman CSVs...")
    people = {row["playerID"]: row for row in read_csv("People.csv")}
    appearances = read_csv("Appearances.csv")
    batting = read_csv("Batting.csv")
    pitching = read_csv("Pitching.csv")
    awards = read_csv("AwardsPlayers.csv")
    allstars = read_csv("AllstarFull.csv")

    print("2. Fetching career bWAR from Baseball-Reference...")
    try:
        bwar_map = fetch_bwar_by_bbref_id()
        print(f"   Loaded career bWAR for {len(bwar_map)} MLB players.")
    except Exception as e:
        print(f"   Warning: Could not download bWAR ({e}). Defaulting career_war to 0.0.")
        bwar_map = {}

    allstar_counts: dict[str, set[int]] = {}
    for row in allstars:
        allstar_counts.setdefault(row["playerID"], set()).add(to_int(row["yearID"]))

    tor_years_by_player: dict[str, set[int]] = {}
    tor_games_by_player: dict[str, int] = {}
    career_games_by_player: dict[str, int] = {}
    player_teams_set: set[tuple[str, str, int]] = set()

    for row in appearances:
        pid = row["playerID"]
        raw_team = row["teamID"]
        team = map_franchise(raw_team)
        year = to_int(row["yearID"])
        g = to_int(row.get("G_all"))
        career_games_by_player[pid] = career_games_by_player.get(pid, 0) + g
        if raw_team == "TOR":
            tor_years_by_player.setdefault(pid, set()).add(year)
            tor_games_by_player[pid] = tor_games_by_player.get(pid, 0) + g
        player_teams_set.add((pid, team, year))

    tor_pids = set(tor_years_by_player.keys())
    print(f"   Found {len(tor_pids)} historical Toronto Blue Jays players.")

    players_out = []
    existing_names = set()

    for pid in sorted(tor_pids):
        p = people.get(pid, {})
        full_name = f"{p.get('nameFirst', '')} {p.get('nameLast', '')}".strip()
        if not full_name:
            continue
        bbref_id = (p.get("bbrefID") or pid).strip()
        career_war = round(bwar_map.get(bbref_id, 0.0), 2)
        as_count = len(allstar_counts.get(pid, set()))
        tor_games = tor_games_by_player.get(pid, 0)
        career_games = career_games_by_player.get(pid, 0)

        popularity_weight = max(
            1,
            round(max(0.0, career_war) * 3.0 + as_count * 12.0 + (tor_games / 25.0))
        )

        yrs = sorted(tor_years_by_player[pid])
        yr_str = str(yrs[0]) if yrs[0] == yrs[-1] else f"{yrs[0]}-{yrs[-1]}"
        norm = normalize_search(full_name)
        existing_names.add(norm)

        players_out.append({
            "player_id": pid,
            "full_name": full_name,
            "search_name": norm,
            "tor_years": yr_str,
            "career_war": career_war,
            "all_star_count": as_count,
            "tor_games": tor_games,
            "career_games": career_games,
            "popularity_weight": popularity_weight,
        })

    teams_out = [
        {"player_id": pid, "team_id": team, "year_id": year}
        for (pid, team, year) in sorted(player_teams_set)
        if pid in tor_pids
    ]

    batting_agg: dict[tuple[str, int, str], dict] = {}
    for row in batting:
        pid = row["playerID"]
        if pid not in tor_pids:
            continue
        year = to_int(row["yearID"])
        team = map_franchise(row["teamID"])
        key = (pid, year, team)
        rec = batting_agg.setdefault(key, {
            "player_id": pid, "year_id": year, "team_id": team,
            "g": 0, "ab": 0, "r": 0, "h": 0, "hr": 0, "rbi": 0, "sb": 0, "bb": 0, "so": 0
        })
        for col in ("g", "ab", "r", "h", "hr", "rbi", "sb", "bb", "so"):
            rec[col] += to_int(row.get(col.upper()))
    batting_out = list(batting_agg.values())

    pitching_agg: dict[tuple[str, int, str], dict] = {}
    for row in pitching:
        pid = row["playerID"]
        if pid not in tor_pids:
            continue
        year = to_int(row["yearID"])
        team = map_franchise(row["teamID"])
        key = (pid, year, team)
        rec = pitching_agg.setdefault(key, {
            "player_id": pid, "year_id": year, "team_id": team,
            "g": 0, "gs": 0, "w": 0, "l": 0, "sv": 0, "ip_outs": 0, "h": 0, "er": 0, "so": 0
        })
        rec["g"] += to_int(row.get("G"))
        rec["gs"] += to_int(row.get("GS"))
        rec["w"] += to_int(row.get("W"))
        rec["l"] += to_int(row.get("L"))
        rec["sv"] += to_int(row.get("SV"))
        rec["ip_outs"] += to_int(row.get("IPouts"))
        rec["h"] += to_int(row.get("H"))
        rec["er"] += to_int(row.get("ER"))
        rec["so"] += to_int(row.get("SO"))
    pitching_out = list(pitching_agg.values())

    awards_out = [
        {
            "player_id": row["playerID"],
            "award_id": row["awardID"].strip(),
            "year_id": to_int(row["yearID"]),
            "lg_id": row.get("lgID", "").strip(),
        }
        for row in awards
        if row["playerID"] in tor_pids
    ]

    print("3. Fetching 2026 Toronto Blue Jays roster from MLB Stats API...")
    try:
        url = "https://statsapi.mlb.com/api/v1/teams/141/roster?rosterType=40Man&season=2026"
        with urllib.request.urlopen(url, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        added_2026 = 0
        for entry in data.get("roster", []):
            person = entry.get("person", {})
            name = person.get("fullName", "").strip()
            mlb_id = person.get("id")
            if not name or not mlb_id:
                continue
            norm = normalize_search(name)
            if norm not in existing_names:
                pid = f"mlb_{mlb_id}"
                players_out.append({
                    "player_id": pid,
                    "full_name": name,
                    "search_name": norm,
                    "tor_years": "2026",
                    "career_war": 0.0,
                    "all_star_count": 0,
                    "tor_games": 1,
                    "career_games": 1,
                    "popularity_weight": 3,
                })
                teams_out.append({"player_id": pid, "team_id": "TOR", "year_id": 2026})
                existing_names.add(norm)
                added_2026 += 1
        print(f"   Added {added_2026} new 2026 Blue Jays roster players.")
    except Exception as e:
        print(f"   Warning: Could not reach MLB Stats API ({e}). Continuing with Lahman data.")


    POS_COLS = {
        "P": "G_p", "C": "G_c", "1B": "G_1b", "2B": "G_2b", "3B": "G_3b",
        "SS": "G_ss", "LF": "G_lf", "CF": "G_cf", "RF": "G_rf", "OF": "G_of", "DH": "G_dh"
    }
    pos_totals: dict[tuple[str, str], list[int]] = {}
    for row in appearances:
        pid = row["playerID"]
        if pid not in tor_pids:
            continue
        is_tor = (row["teamID"] == "TOR")
        for pos_code, col_name in POS_COLS.items():
            g = to_int(row.get(col_name))
            if g > 0:
                totals = pos_totals.setdefault((pid, pos_code), [0, 0])
                totals[0] += g
                if is_tor:
                    totals[1] += g
    positions_out = [
        {"player_id": pid, "pos": pos, "career_games": vals[0], "tor_games": vals[1]}
        for (pid, pos), vals in sorted(pos_totals.items())
    ]

    output = {
        "players": players_out,
        "player_teams": teams_out,
        "player_seasons_batting": batting_out,
        "player_seasons_pitching": pitching_out,
        "player_awards": awards_out,
        "player_positions": positions_out,
    }

    with open(OUT_FILE, "w", encoding="utf-8") as f:
        json.dump(output, f, separators=(",", ":"), ensure_ascii=False)

    print(f"4. Done! Saved {len(players_out)} players with exact bWAR & popularity weights to {OUT_FILE}.")

if __name__ == "__main__":
    main()
