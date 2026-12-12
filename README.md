[![Tests](https://github.com/johnbulaong/jaydle/actions/workflows/test.yml/badge.svg)](https://github.com/johnbulaong/jaydle/actions/workflows/test.yml)
```mermaid
flowchart LR
  Build["scripts/build_seed.py"] --> Json["scripts/seed_data.json"]
  Json --> Loader["scripts/seed-db.mjs"]
  Loader --> Neon[("Neon Postgres")]

  Browser["Browser"] --> Next["Next.js app"]
  Next --> Neon
```
