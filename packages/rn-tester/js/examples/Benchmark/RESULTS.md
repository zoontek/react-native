# Benchmark results

Results of the RNTester **Benchmarks** screen (`js/examples/Benchmark`), kept to track performance changes over time. Add new runs at the top of [Runs](#runs).

## How to run

1. Build RNTester in **Release** and install it on a **physical device**. Debug and simulator numbers only show that the screen works.
2. Open **APIs > Benchmarks**, pick an example, and run each workload.
3. Relaunch the app and run again. Do at least 4 fresh launches per build. Report the median of the per-launch medians.
4. To compare two builds, alternate them on the same device. Keep the device, OS, battery state and data the same.

Each run also logs its raw samples as one JSON line with the `[RNTesterBenchmark]` prefix.

To run the screen automatically and get the table rows below, use [`packages/rn-tester/benchmark-e2e`](../../../benchmark-e2e/README.md) (iOS only).

## What is measured

### Layout

Three workloads from [NitroUI PR #623](https://github.com/margelo/nitro-ui/pull/623): a 32-row feed, and 4-ary trees of 341 and 5,461 native views (`collapsable={false}` on every node). Each run is 6 warm-up cycles and 24 measured cycles. Times are in ms, median [p25 to p75].

| Column | From | To |
| --- | --- | --- |
| commit | `setState` | Ref callback of a sentinel view: React render, shadow tree commit, Yoga layout |
| mount | Ref callback | IntersectionObserver mount hook, called on the UI thread after the native mount |
| total | `setState` | Native mount (commit + mount) |

`mount` and `total` need IntersectionObserver, which the `enableIntersectionObserverByDefault` feature flag turns on. The flag is off in the OSS Stable release level, so RNTester shows `commit` only.

### TurboModule

Sync calls on the platform sample module (`SampleTurboModule`, Objective-C on iOS, Kotlin on Android) and the C++ sample module (`NativeCxxModuleExample`). 5 runs of 200,000 calls per method. Times are in ns per call, median [min to max].

## Runs

### 2026-12-03: Android emulator, Release

An emulator runs on the host CPU, so these numbers do not predict a phone. Compare them only with runs on the same emulator and host.

| | |
| --- | --- |
| Commit | `429d73e78f0` with the Benchmarks screen applied (not yet committed) |
| Build | Release, `arm64-v8a`, R8 on, Hermes bytecode |
| Device | Pixel 8a emulator (`Pixel_8a` AVD), Android 14 (API 34), arm64-v8a |
| Host | Mac17,2 (Apple M5), macOS 27.0.1 |
| Release level | Stable (IntersectionObserver off, commit only) |
| Launches | 1 per workload |

#### Layout (ms, commit only)

| Workload | Step | commit |
| --- | --- | ---: |
| Feed, 32 rows | Mount 32 feed rows | 4.26 [3.95 to 4.56] |
| | Update one row | 0.58 [0.51 to 0.75] |
| | Update all rows | 2.93 [2.79 to 3.35] |
| | Remove feed | 0.68 [0.56 to 0.87] |
| Tree, 341 views | Mount 341 views | 3.93 [3.74 to 4.27] |
| | Update one leaf | 1.75 [1.71 to 1.96] |
| | Resize tree | 2.22 [2.12 to 2.35] |
| | Remove tree | 0.83 [0.75 to 0.96] |
| Tree, 5,461 views | Mount 5,461 views | 64.88 [62.58 to 68.52] |
| | Change one leaf width | 27.16 [25.92 to 28.63] |
| | Remove tree | 11.25 [10.88 to 11.98] |

#### TurboModule

Not measured. In this R8 build, the first `SampleTurboModule` call crashes RNTester: `IllegalStateException: A launcher is already registered for key 'com.facebook.fbreact.specs.SampleTurboModule:e2'`. `ReactActivityResultCallerImpl` keys launchers by contract class name, and R8 merged `ActivityResultContracts$RequestPermission` into another contract class (`e2`), so two contracts share one key.

### 2026-12-03: iOS simulator, Debug (harness check, not a baseline)

These numbers check that the screen and its timers work. Do not compare Release device numbers with them.

| | |
| --- | --- |
| Commit | `429d73e78f0` with the Benchmarks screen applied (not yet committed) |
| Build | Debug, Metro dev server |
| Device | iPhone 18 Pro simulator, iOS 27.0 |
| Host | Mac17,2 (Apple M5), macOS 27.0.1, Xcode 27.0 |
| Release level | Stable (IntersectionObserver off, commit only) |
| Launches | 1 per workload |

#### Layout (ms, commit only)

| Workload | Step | commit |
| --- | --- | ---: |
| Feed, 32 rows | Mount 32 feed rows | 18.39 [17.32 to 21.28] |
| | Update one row | 1.31 [1.12 to 1.39] |
| | Update all rows | 11.07 [9.05 to 12.07] |
| | Remove feed | 1.20 [1.06 to 1.43] |
| Tree, 341 views | Mount 341 views | 20.55 [20.02 to 24.43] |
| | Update one leaf | 8.60 [8.07 to 11.92] |
| | Resize tree | 8.03 [7.75 to 10.59] |
| | Remove tree | 1.35 [1.27 to 1.41] |
| Tree, 5,461 views | Mount 5,461 views | 317.77 [316.20 to 323.32] |
| | Change one leaf width | 154.23 [124.56 to 172.73] |
| | Remove tree | 13.56 [13.51 to 13.93] |

#### TurboModule (ns per call)

| Method | Objective-C sample | C++ sample |
| --- | ---: | ---: |
| `getBool(boolean)` | 875.27 [866.88 to 904.50] | 85.99 [84.69 to 86.47] |
| `getNumber(number)` | 849.99 [827.59 to 909.40] | 60.91 [60.44 to 62.91] |
| `getString(string)` | 1196.17 [1184.58 to 1254.02] | 151.11 [148.96 to 154.91] |
| `getObject(object)` | 2272.15 [2258.63 to 2280.50] | 483.30 [481.41 to 486.81] |
