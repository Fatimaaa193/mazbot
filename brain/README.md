# SysPet - Brain Component

## Overview
The Brain analyzes recorded system history (`logs/metrics.csv`), learns the machine's "normal" baseline, and predicts Mazbot's mood for the next 30 minutes using a moving average and linear trend model.

## How It Works
1. Reads recent measurements from `logs/metrics.csv`.
2. Computes the historical baseline average ("normal") and a short-window moving average + least-squares trend slope.
3. Projects CPU, memory, disk, and temperature 30 minutes ahead.
4. Outputs the prediction, reason, and `predicted_mood` to `brain-data.json` and prints it to stdout.

## Why This Fits Our Data
Our stress-diary measurements show steady idle baselines (e.g. low CPU, stable disk) punctuated by ramps during workloads. A moving average smooths out brief 5-second spikes while the linear slope catches sustained upward trends before thresholds are crossed.

## Owner
Member 3 - Brain
