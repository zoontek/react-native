/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @format
 */

import type {Screen} from 'e2e';

import {test} from '@e2e-dev/mobile';
import {expect} from 'e2e';

const RESULT_TIMEOUT = 900_000;

// Workloads and steps of packages/rn-tester/js/examples/Benchmark/LayoutBenchmark.js.
const LAYOUT_WORKLOADS: ReadonlyArray<[string, ReadonlyArray<string>]> = [
  [
    'Feed, 32 rows',
    ['Mount 32 feed rows', 'Update one row', 'Update all rows', 'Remove feed'],
  ],
  [
    'Tree, 341 views',
    ['Mount 341 views', 'Update one leaf', 'Resize tree', 'Remove tree'],
  ],
  [
    'Tree, 5,461 views',
    ['Mount 5,461 views', 'Change one leaf width', 'Remove tree'],
  ],
];

// Cases of packages/rn-tester/js/examples/Benchmark/TurboModuleBenchmark.js.
const TURBOMODULE_METHODS = [
  'getBool(boolean)',
  'getNumber(number)',
  'getString(string)',
  'getObject(object)',
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Android draws `Button` titles in upper case.
function buttonName(title: string): RegExp {
  return new RegExp(`^${escapeRegExp(title)}$`, 'i');
}

async function openBenchmark(screen: Screen, example: string): Promise<void> {
  await screen.getByText('APIs').tap();
  await screen.getByPlaceholder(/Search/).fill('Benchmarks');
  await screen.getByTestId('Benchmarks').tap();
  await screen.getByTestId(example).tap();
}

async function readText(screen: Screen, testID: string): Promise<string> {
  const text = await screen.getByTestId(testID).textContent();
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

test('layout benchmark', async ({app, platform, screen}) => {
  const rows: Array<string> = [];

  for (const [workload, steps] of LAYOUT_WORKLOADS) {
    // A fresh launch per workload, so the screen shows one result table.
    await app.open();
    await openBenchmark(screen, 'Layout: mount and update');
    await screen.getByRole('button', buttonName(workload)).tap();
    await expect(
      screen.getByText(new RegExp(`^${escapeRegExp(workload)} \\(${platform}`)),
    ).toBeVisible({timeout: RESULT_TIMEOUT});
    await screen.scrollTo('bottom');

    for (const [index, step] of steps.entries()) {
      const values = await readText(screen, `${workload}: ${step}`);
      rows.push(`| ${index === 0 ? workload : ''} | ${step} | ${values} |`);
    }
  }

  console.log(['Layout (ms)', ...rows].join('\n'));
});

test('turbomodule benchmark', async ({app, screen}) => {
  await app.open();
  await openBenchmark(screen, 'TurboModule: sync calls');
  await screen.getByRole('button', buttonName('Run')).tap();
  await expect(screen.getByText(/^Nanoseconds per call/)).toBeVisible({
    timeout: RESULT_TIMEOUT,
  });
  await screen.scrollTo('bottom');

  const rows: Array<string> = [];
  for (const method of TURBOMODULE_METHODS) {
    const platformModule = await readText(screen, `platform: ${method}`);
    const cxxModule = await readText(screen, `cxx: ${method}`);
    rows.push(`| \`${method}\` | ${platformModule} | ${cxxModule} |`);
  }

  console.log(['TurboModule (ns per call)', ...rows].join('\n'));
});
