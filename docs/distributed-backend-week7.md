# Week 7 Repeated Trials and Comparative Analysis

## Summary

Week 7 treats the week 6 platform as a research instrument rather than only a demo environment. The main objective is to run repeated experiments and aggregate the results into report-ready evidence.

## What Was Added

- `scripts/run-week7-study.mjs`
- repeated execution of the week 6 experiment runner
- automatic collection of trial-level summaries
- aggregated outputs in:
  - `study-summary.json`
  - `trial-summary.csv`
  - `study-report.md`

## Week 7 Workflow

Run from the repository root:

```bash
node scripts/run-week7-study.mjs
```

Default behavior:

- runs the full week 6 suite three times
- reads each run's `result.json` files
- computes pass rates and basic summary statistics
- writes study outputs under `artifacts/studies/<timestamp>/`

## Current Aggregated Measures

The week 7 study script currently aggregates:

- duplicate-event delta
- duplicate count on the processed delivery
- notification failure delta
- pause/recovery queue backlog
- processed-delivery delta after recovery
- forced-auth-failure response status
- observed auth-delay latency

## Why This Matters for the Report

Week 7 moves the project from:

- "the system can show one interesting failure"

to:

- "the monitored properties can be evaluated repeatedly and summarized quantitatively"

That is much closer to the style expected in a verification and validation research project.
