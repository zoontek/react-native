/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow strict-local
 * @format
 */

import {Platform} from 'react-native';

export type Summary = Readonly<{
  n: number,
  median: number,
  p25: number,
  p75: number,
  min: number,
  max: number,
}>;

function quantile(sorted: ReadonlyArray<number>, q: number): number {
  if (sorted.length === 0) {
    return NaN;
  }
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function summarize(samples: ReadonlyArray<number>): Summary {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    n: sorted.length,
    median: quantile(sorted, 0.5),
    p25: quantile(sorted, 0.25),
    p75: quantile(sorted, 0.75),
    min: sorted.length > 0 ? sorted[0] : NaN,
    max: sorted.length > 0 ? sorted[sorted.length - 1] : NaN,
  };
}

export function formatNumber(value: number): string {
  return value.toFixed(2);
}

export function describeEnvironment(): string {
  return `${Platform.OS} ${String(Platform.Version)}, ${
    __DEV__ ? 'Debug' : 'Release'
  }`;
}

/**
 * Logs raw samples as one JSON line, so results from several fresh launches
 * can be collected from the device log and combined.
 */
export function logBenchmarkResult(name: string, result: unknown): void {
  console.log(
    `[RNTesterBenchmark] ${JSON.stringify({
      name,
      os: Platform.OS,
      osVersion: String(Platform.Version),
      dev: __DEV__,
      result,
    })}`,
  );
}
