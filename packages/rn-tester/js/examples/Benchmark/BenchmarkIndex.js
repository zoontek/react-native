/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow strict-local
 * @format
 */

import type {RNTesterModuleExample} from '../../types/RNTesterTypes';

import * as LayoutBenchmark from './LayoutBenchmark';
import * as TurboModuleBenchmark from './TurboModuleBenchmark';

export const title = 'Benchmarks';
export const category = 'Basic';
export const description =
  'Repeatable workloads to compare React Native builds. Run them in a Release build on a physical device.';
export const showIndividualExamples = true;
export const examples: Array<RNTesterModuleExample> = [
  LayoutBenchmark,
  TurboModuleBenchmark,
];
