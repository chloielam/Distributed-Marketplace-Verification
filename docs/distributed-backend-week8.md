# Week 8 Baseline vs Fault Comparison and Report Packaging

## Summary

Week 8 turns the repeated trial outputs into a direct comparison between normal behavior and injected-fault behavior. This makes the evidence easier to use in the discussion, evaluation, and conclusion sections of the report.

## What Was Added

- `scripts/run-week8-comparison.mjs`
- baseline trials without injected faults
- automatic execution of the week 7 fault study
- comparison outputs in:
  - `baseline-summary.json`
  - `fault-study-summary.json`
  - `comparison-summary.json`
  - `comparison-report.md`

## Week 8 Workflow

Run from the repository root:

```bash
node scripts/run-week8-comparison.mjs
```

Default behavior:

- executes baseline trials
- executes the week 7 repeated fault study
- compares baseline means with fault-study means
- writes outputs under `artifacts/comparisons/<timestamp>/`

## Comparison Focus

Current comparisons include:

- baseline protected-route latency vs injected auth-delay latency
- baseline duplicate delta vs duplicate-event fault delta
- baseline failure delta vs notification-failure delta
- baseline queue state vs pause/recovery backlog state
- baseline processed-event delta vs recovery processed-event delta

## Why This Matters

Week 8 supports report claims such as:

- monitored faults change observable runtime behavior relative to baseline
- the monitoring stack detects these changes consistently
- the distributed backend can be evaluated comparatively rather than only descriptively
