
# SysPet - Senses Component

## Overview
The Senses component collects system performance information for Mazbot, the SysPet mascot.

## Collected Metrics
- CPU load averages (1, 5 and 15 minutes)
- Actual CPU usage percentage
- Memory used and total memory
- Disk used, free and total space
- Network received and transmitted bytes

## Files
- `collector.py`: Collects system metrics.
- `logger.py`: Collects metrics periodically and saves them to CSV.

## Requirements
- Python 3
- Linux environment
- No additional Python packages required

## How to Run

From the project root directory:

```bash
python3 senses/collector.py
```

To start periodic logging:

```bash
python3 senses/logger.py
```

The logger saves measurements to:

`logs/metrics.csv`

The collection interval is currently 5 seconds, plus the time needed to collect CPU usage.

## Error Handling
The collector handles unavailable or invalid system information. Unavailable measurements are represented as empty CSV fields where applicable.

## Owner
Member 1 - Senses
