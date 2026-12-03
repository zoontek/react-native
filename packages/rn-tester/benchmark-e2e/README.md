# RNTester benchmark e2e

Runs the RNTester **Benchmarks** screen ([`js/examples/Benchmark`](../js/examples/Benchmark)) with [e2e](https://e2e.com) on iOS and Android, and prints the results as Markdown table rows for [`RESULTS.md`](../js/examples/Benchmark/RESULTS.md).

This folder is not a Yarn workspace. e2e needs Node `^22.22.3 || >=24.8.0`, which is narrower than the range the repository supports, so it has its own `yarn.lock` and install.

## Run

1. Build and install RNTester. For numbers you record, use a Release build:
   - iOS, on a booted simulator: `yarn --cwd packages/rn-tester e2e-build-ios`
   - Android, on a running emulator or a connected device: `yarn --cwd packages/rn-tester e2e-build-android`
2. Install and check the setup:

   ```sh
   cd packages/rn-tester/benchmark-e2e
   yarn install
   yarn doctor
   ```

3. Run the benchmarks on one platform:

   ```sh
   yarn test --target ios
   yarn test --target android
   ```

   When more than one device is running, set `E2E_IOS_DEVICE` (simulator name or UDID) or `E2E_ANDROID_DEVICE` (emulator name or adb serial).

The tests print one block per benchmark. Copy the rows into a new entry in `RESULTS.md`. Reports, traces and screenshots go to `.e2e/`.

The scripts set `E2E_TELEMETRY_DISABLED=1`. The tests use no AI model.
