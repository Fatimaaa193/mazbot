# Stress Test Diary

## Experiment 1: CPU Stress

- Date: 17 December 2026
- Start time: 12:42:29 EET
- Test duration: 30 seconds
- Command: `stress --cpu 1 --timeout 30s`
- CPU workers: 1

### Observations
- CPU usage was mostly 0% before the test.
- Recorded CPU usage reached approximately 6.25%.
- The one-minute load average increased during the test.
- Memory and disk usage remained relatively stable.

### Result
The Senses collector successfully recorded CPU measurements during a CPU stress experiment.

### Evidence
CSV file: `logs/metrics.csv`

## Experiment 2: Memory Stress

- Date: 17 December 2026
- Test duration: 30 seconds
- Command: `stress --vm 1 --vm-bytes 256M --timeout 30s`
- Memory worker: 1
- Memory allocation: 256 MB

### Observations
- Memory usage was approximately 423 MB before the test.
- Memory usage increased to approximately 672 MB during the test.
- Memory usage later decreased as the test continued.
- Disk usage remained stable at approximately 0.18%.

### Result
The Senses collector successfully recorded increased memory usage during a memory stress experiment.

### Evidence
CSV file: `logs/metrics.csv`

## Experiment 3: Disk Stress

- Date: 17 December 2026
- Test duration: 30 seconds
- Command: `stress --hdd 1 --hdd-bytes 100M --timeout 30s`
- Disk worker: 1
- Temporary data: 100 MB

### Observations
- Disk usage was approximately 1.76 GB before the test.
- Disk usage increased to approximately 1.86 GB during the test.
- Disk usage returned to approximately 1.76 GB after the temporary data was removed.
- CPU usage increased during disk activity.

### Result
The Senses collector successfully recorded disk usage changes during a disk stress experiment.

### Evidence
CSV file: `logs/metrics.csv`
