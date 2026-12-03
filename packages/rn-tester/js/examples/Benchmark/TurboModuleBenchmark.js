/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow strict-local
 * @format
 */

import type {ObjectStruct} from '../../../NativeCxxModuleExample/NativeCxxModuleExample';
import type {Summary} from './BenchmarkStats';

import RNTesterText from '../../components/RNTesterText';
import {
  describeEnvironment,
  formatNumber,
  logBenchmarkResult,
  summarize,
} from './BenchmarkStats';
import * as React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {Button, Platform, StyleSheet, View} from 'react-native';

export const name = 'TurboModule';
export const title = 'TurboModule: sync calls';
export const description =
  'Calls sync methods on the platform sample module and on the C++ sample module, ' +
  'and reports the time per call.';

export function render(): React.Node {
  return <TurboModuleBenchmark />;
}

const WARMUP_CALLS = 10000;
const CALLS_PER_RUN = 200000;
const RUNS = 5;

type Case = Readonly<{
  moduleKey: 'platform' | 'cxx',
  module: string,
  method: string,
  call: (iteration: number) => unknown,
}>;

const OBJECT_ARGUMENT: ObjectStruct = {a: 1, b: 'two'};

function getCases(): ReadonlyArray<Case> {
  // Load the modules on first run, not when RNTester loads this example. On
  // Android, an early SampleTurboModule init crashes RNTester at startup.
  const NativeSampleTurboModule =
    require('../TurboModule/NativeSampleTurboModule').default;
  const NativeCxxModuleExample =
    require('../../../NativeCxxModuleExample/NativeCxxModuleExample').default;

  const platformModule =
    Platform.OS === 'ios' ? 'Objective-C sample' : 'Kotlin sample';
  const cases: Array<Case> = [
    {
      moduleKey: 'platform',
      module: platformModule,
      method: 'getBool(boolean)',
      call: iteration => NativeSampleTurboModule.getBool(iteration % 2 === 0),
    },
    {
      moduleKey: 'platform',
      module: platformModule,
      method: 'getNumber(number)',
      call: iteration => NativeSampleTurboModule.getNumber(iteration),
    },
    {
      moduleKey: 'platform',
      module: platformModule,
      method: 'getString(string)',
      call: () => NativeSampleTurboModule.getString('hello'),
    },
    {
      moduleKey: 'platform',
      module: platformModule,
      method: 'getObject(object)',
      call: () => NativeSampleTurboModule.getObject(OBJECT_ARGUMENT),
    },
  ];

  const cxxModule = NativeCxxModuleExample;
  if (cxxModule != null) {
    cases.push(
      {
        moduleKey: 'cxx',
        module: 'C++ sample',
        method: 'getBool(boolean)',
        call: iteration => cxxModule.getBool(iteration % 2 === 0),
      },
      {
        moduleKey: 'cxx',
        module: 'C++ sample',
        method: 'getNumber(number)',
        call: iteration => cxxModule.getNumber(iteration),
      },
      {
        moduleKey: 'cxx',
        module: 'C++ sample',
        method: 'getString(string)',
        call: () => cxxModule.getString('hello'),
      },
      {
        moduleKey: 'cxx',
        module: 'C++ sample',
        method: 'getObject(object)',
        call: () => cxxModule.getObject(OBJECT_ARGUMENT),
      },
    );
  }
  return cases;
}

function nanosecondsPerCall(testCase: Case, calls: number): number {
  const {call} = testCase;
  const start = performance.now();
  for (let iteration = 0; iteration < calls; iteration++) {
    call(iteration);
  }
  const end = performance.now();
  return ((end - start) * 1e6) / calls;
}

function yieldToUI(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

type CaseResult = Readonly<{
  moduleKey: 'platform' | 'cxx',
  module: string,
  method: string,
  nanoseconds: Summary,
}>;

async function runCases(
  isCancelled: () => boolean,
): Promise<?ReadonlyArray<CaseResult>> {
  const cases = getCases();
  const samples = cases.map(() => [] as Array<number>);

  for (const testCase of cases) {
    nanosecondsPerCall(testCase, WARMUP_CALLS);
  }

  // Alternate the cases in each run so a slow period on the device does not
  // land on one case only.
  for (let run = 0; run < RUNS; run++) {
    for (let index = 0; index < cases.length; index++) {
      await yieldToUI();
      if (isCancelled()) {
        return null;
      }
      samples[index].push(nanosecondsPerCall(cases[index], CALLS_PER_RUN));
    }
  }

  logBenchmarkResult('turbomodule/sync-calls', {
    callsPerRun: CALLS_PER_RUN,
    runs: RUNS,
    cases: cases.map((testCase, index) => ({
      module: testCase.module,
      method: testCase.method,
      nanosecondsPerCall: samples[index],
    })),
  });

  return cases.map((testCase, index) => ({
    moduleKey: testCase.moduleKey,
    module: testCase.module,
    method: testCase.method,
    nanoseconds: summarize(samples[index]),
  }));
}

function TurboModuleBenchmark(): React.Node {
  const cancelledRef = useRef(false);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<?ReadonlyArray<CaseResult>>(null);
  const [environment, setEnvironment] = useState<?string>(null);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  const run = useCallback(() => {
    setRunning(true);
    runCases(() => cancelledRef.current)
      .then(caseResults => {
        if (caseResults != null) {
          setResults(caseResults);
          setEnvironment(describeEnvironment());
        }
      })
      .finally(() => {
        if (!cancelledRef.current) {
          setRunning(false);
        }
      });
  }, []);

  return (
    <View>
      <RNTesterText style={styles.message}>
        {__DEV__
          ? 'Debug build: use a Release build for numbers you report.'
          : `${RUNS} runs of ${CALLS_PER_RUN} calls per method. Raw samples are logged with the [RNTesterBenchmark] prefix.`}
      </RNTesterText>
      <View style={styles.buttons}>
        <Button
          title={running ? 'Running' : 'Run'}
          disabled={running}
          onPress={run}
        />
      </View>
      {results != null && environment != null ? (
        <View style={styles.result}>
          <RNTesterText style={styles.resultTitle}>
            {`Nanoseconds per call, median [min to max] (${environment})`}
          </RNTesterText>
          {results.map(result => (
            <View key={result.module + result.method} style={styles.resultRow}>
              <RNTesterText selectable={true} style={styles.resultName}>
                {`${result.module}: ${result.method}`}
              </RNTesterText>
              <RNTesterText
                selectable={true}
                style={styles.resultValues}
                testID={`${result.moduleKey}: ${result.method}`}>
                {`${formatNumber(result.nanoseconds.median)} [${formatNumber(
                  result.nanoseconds.min,
                )} to ${formatNumber(result.nanoseconds.max)}]`}
              </RNTesterText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  message: {
    padding: 10,
  },
  buttons: {
    paddingHorizontal: 10,
  },
  result: {
    padding: 10,
    gap: 4,
  },
  resultTitle: {
    fontWeight: 'bold',
  },
  resultRow: {
    flexDirection: 'row',
    gap: 8,
  },
  resultName: {
    flex: 3,
  },
  resultValues: {
    flex: 2,
    fontVariant: ['tabular-nums'],
  },
});
