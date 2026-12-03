/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @flow strict-local
 * @format
 */

import type {Summary} from './BenchmarkStats';

import RNTesterText from '../../components/RNTesterText';
import {
  describeEnvironment,
  formatNumber,
  logBenchmarkResult,
  summarize,
} from './BenchmarkStats';
import * as React from 'react';
import {
  type ElementRef,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {Button, StyleSheet, Text, View} from 'react-native';

export const name = 'Layout';
export const title = 'Layout: mount and update';
export const description =
  'Mounts and updates a 32-row feed and 4-ary trees of 341 and 5,461 native views. ' +
  'Each step is timed from the state update to the native mount, or to the commit when IntersectionObserver is off.';

export function render(): React.Node {
  return <LayoutBenchmark />;
}

const WARMUP_CYCLES = 6;
const MEASURED_CYCLES = 24;
const STEP_TIMEOUT_MS = 10000;

const FEED_ROWS = 32;
const UPDATED_FEED_ROW = 16;
const STAGE_SIZE = 300;
const RESIZED_TREE_WIDTH = 260;
const CHANGED_LEAF_WIDTH = 2;

type Content =
  | Readonly<{kind: 'none'}>
  | Readonly<{kind: 'feed', revisions: ReadonlyArray<number>}>
  | Readonly<{
      kind: 'tree',
      maxDepth: number,
      rootWidth: number,
      targetLeafWidth: ?number,
    }>;

type Step = Readonly<{
  name: string,
  next: (previous: Content) => Content,
}>;

type Workload = Readonly<{
  key: string,
  title: string,
  steps: ReadonlyArray<Step>,
}>;

const NO_CONTENT: Content = {kind: 'none'};

function updateFeed(
  previous: Content,
  update: (revisions: ReadonlyArray<number>) => ReadonlyArray<number>,
): Content {
  if (previous.kind !== 'feed') {
    throw new Error(`Expected a mounted feed, got ${previous.kind}.`);
  }
  return {kind: 'feed', revisions: update(previous.revisions)};
}

function updateTree(
  previous: Content,
  update: {rootWidth?: number, targetLeafWidth?: number},
): Content {
  if (previous.kind !== 'tree') {
    throw new Error(`Expected a mounted tree, got ${previous.kind}.`);
  }
  return {...previous, ...update};
}

function mountTree(maxDepth: number): Content {
  return {
    kind: 'tree',
    maxDepth,
    rootWidth: STAGE_SIZE,
    targetLeafWidth: null,
  };
}

// A 4-ary tree with leaves at depth 4 has 341 views. With leaves at depth 6,
// it has 5,461 views. These match the trees in NitroUI's layout benchmark.
const WORKLOADS: ReadonlyArray<Workload> = [
  {
    key: 'feed',
    title: 'Feed, 32 rows',
    steps: [
      {
        name: 'Mount 32 feed rows',
        next: () => ({kind: 'feed', revisions: Array(FEED_ROWS).fill(0)}),
      },
      {
        name: 'Update one row',
        next: previous =>
          updateFeed(previous, revisions =>
            revisions.map((revision, index) =>
              index === UPDATED_FEED_ROW ? revision + 1 : revision,
            ),
          ),
      },
      {
        name: 'Update all rows',
        next: previous =>
          updateFeed(previous, revisions =>
            revisions.map(revision => revision + 1),
          ),
      },
      {name: 'Remove feed', next: () => NO_CONTENT},
    ],
  },
  {
    key: 'tree341',
    title: 'Tree, 341 views',
    steps: [
      {name: 'Mount 341 views', next: () => mountTree(4)},
      {
        name: 'Update one leaf',
        next: previous =>
          updateTree(previous, {targetLeafWidth: CHANGED_LEAF_WIDTH}),
      },
      {
        name: 'Resize tree',
        next: previous => updateTree(previous, {rootWidth: RESIZED_TREE_WIDTH}),
      },
      {name: 'Remove tree', next: () => NO_CONTENT},
    ],
  },
  {
    key: 'tree5461',
    title: 'Tree, 5,461 views',
    steps: [
      {name: 'Mount 5,461 views', next: () => mountTree(6)},
      {
        name: 'Change one leaf width',
        next: previous =>
          updateTree(previous, {targetLeafWidth: CHANGED_LEAF_WIDTH}),
      },
      {name: 'Remove tree', next: () => NO_CONTENT},
    ],
  },
];

// `mountedAt` is null when the timer cannot see the native mount.
type MountMark = Readonly<{committedAt: number, mountedAt: ?number}>;

interface Timer {
  readonly measuresMount: boolean;
  waitForMount(): Promise<MountMark>;
  attach(target: ElementRef<typeof View>): void;
  disconnect(): void;
}

/**
 * Times the native mount of a commit.
 *
 * Each measured update also remounts a 1x1 sentinel view. Its ref callback
 * runs after React called `completeRoot`, so the shadow tree commit and
 * layout are done. The first IntersectionObserver entry for the sentinel
 * is recorded by the mount hook, which the host platform calls on the UI
 * thread after it mounts the commit.
 */
class MountTimer implements Timer {
  readonly measuresMount: boolean = true;
  _observer: IntersectionObserver;
  _target: ?ElementRef<typeof View> = null;
  _committedAt: number = 0;
  _resolve: ?(mark: MountMark) => void = null;

  constructor() {
    this._observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        this._observer.unobserve(entry.target);
        const target: unknown = entry.target;
        if (target !== this._target) {
          continue;
        }
        this._target = null;
        const resolve = this._resolve;
        this._resolve = null;
        resolve?.({committedAt: this._committedAt, mountedAt: entry.time});
      }
    });
  }

  waitForMount(): Promise<MountMark> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this._resolve = null;
        reject(new Error('No mount notification for the sentinel view.'));
      }, STEP_TIMEOUT_MS);
      this._resolve = mark => {
        clearTimeout(timeout);
        resolve(mark);
      };
    });
  }

  attach(target: ElementRef<typeof View>): void {
    this._committedAt = performance.now();
    if (this._target != null) {
      // $FlowFixMe[incompatible-type] React Native host instances implement the global Element interface.
      this._observer.unobserve(this._target);
    }
    this._target = target;
    // $FlowFixMe[incompatible-type] React Native host instances implement the global Element interface.
    this._observer.observe(target);
  }

  disconnect(): void {
    this._resolve = null;
    this._target = null;
    this._observer.disconnect();
  }
}

/**
 * Used when IntersectionObserver is not available (the
 * `enableIntersectionObserverByDefault` feature flag is off). It stops at the
 * sentinel's ref callback: render, shadow tree commit and layout, without the
 * native mount.
 */
class CommitTimer implements Timer {
  readonly measuresMount: boolean = false;
  _resolve: ?(mark: MountMark) => void = null;

  waitForMount(): Promise<MountMark> {
    return new Promise(resolve => {
      this._resolve = resolve;
    });
  }

  attach(_target: ElementRef<typeof View>): void {
    const resolve = this._resolve;
    this._resolve = null;
    resolve?.({committedAt: performance.now(), mountedAt: null});
  }

  disconnect(): void {
    this._resolve = null;
  }
}

function createTimer(): Timer {
  return typeof IntersectionObserver === 'function'
    ? new MountTimer()
    : new CommitTimer();
}

type StageState = Readonly<{content: Content, sentinelKey: number}>;

type StageController = Readonly<{
  apply: (step: Step) => void,
}>;

const FeedRow = memo(function FeedRow({
  index,
  revision,
}: Readonly<{index: number, revision: number}>): React.Node {
  return (
    <View style={styles.feedRow}>
      <View style={styles.avatar} />
      <View style={styles.feedBody}>
        <Text numberOfLines={1} style={styles.feedAuthor}>
          {`Author ${index}`}
        </Text>
        <Text numberOfLines={2} style={styles.feedText}>
          {`Post ${index}, revision ${revision}. A short paragraph that wraps across two lines in the row.`}
        </Text>
        <View style={styles.feedFooter}>
          <Text style={styles.feedMeta}>
            {`${(index * 7 + revision) % 100} likes`}
          </Text>
          <Text style={styles.feedMeta}>
            {`${(index * 3 + revision) % 20} replies`}
          </Text>
        </View>
      </View>
    </View>
  );
});

type TreeNodeProps = Readonly<{
  depth: number,
  maxDepth: number,
  isTargetPath: boolean,
  targetLeafWidth: ?number,
  rootWidth?: number,
}>;

// Columns at even depths and rows at odd depths, so the parents of the
// leaves are rows and a leaf width change moves its siblings. The target
// leaf is the last leaf. Only the nodes on its path get new props when it
// changes. `collapsable={false}` keeps every node as a native view.
const TreeNode = memo(function TreeNode({
  depth,
  maxDepth,
  isTargetPath,
  targetLeafWidth,
  rootWidth,
}: TreeNodeProps): React.Node {
  const rootStyle =
    rootWidth != null ? {flex: 0, width: rootWidth, height: STAGE_SIZE} : null;

  if (depth === maxDepth) {
    const leafStyle =
      isTargetPath && targetLeafWidth != null
        ? {flex: 0, width: targetLeafWidth}
        : null;
    return <View collapsable={false} style={[styles.treeLeaf, leafStyle]} />;
  }

  const children = [];
  for (let index = 0; index < 4; index++) {
    const childIsTarget = isTargetPath && index === 3;
    children.push(
      <TreeNode
        key={index}
        depth={depth + 1}
        maxDepth={maxDepth}
        isTargetPath={childIsTarget}
        targetLeafWidth={childIsTarget ? targetLeafWidth : null}
      />,
    );
  }
  return (
    <View
      collapsable={false}
      style={[depth % 2 === 0 ? styles.treeColumn : styles.treeRow, rootStyle]}>
      {children}
    </View>
  );
});

function StageContent({content}: Readonly<{content: Content}>): React.Node {
  switch (content.kind) {
    case 'none':
      return null;
    case 'feed':
      return content.revisions.map((revision, index) => (
        <FeedRow key={index} index={index} revision={revision} />
      ));
    case 'tree':
      return (
        <TreeNode
          depth={0}
          maxDepth={content.maxDepth}
          isTargetPath={true}
          targetLeafWidth={content.targetLeafWidth}
          rootWidth={content.rootWidth}
        />
      );
  }
}

function Stage({
  timer,
  controllerRef,
}: Readonly<{
  timer: Timer,
  controllerRef: {current: ?StageController},
}>): React.Node {
  const [state, setState] = useState<StageState>({
    content: NO_CONTENT,
    sentinelKey: 0,
  });

  useLayoutEffect(() => {
    controllerRef.current = {
      apply: step =>
        setState(previous => ({
          content: step.next(previous.content),
          sentinelKey: previous.sentinelKey + 1,
        })),
    };
    return () => {
      controllerRef.current = null;
    };
  }, [controllerRef]);

  const attachSentinel = useCallback(
    (sentinel: ?ElementRef<typeof View>) => {
      if (sentinel != null) {
        timer.attach(sentinel);
      }
    },
    [timer],
  );

  return (
    <>
      <View
        key={state.sentinelKey}
        ref={attachSentinel}
        collapsable={false}
        style={styles.sentinel}
      />
      <View style={styles.stage}>
        <StageContent content={state.content} />
      </View>
    </>
  );
}

type StepResult = Readonly<{
  name: string,
  commit: Summary,
  // Null when the timer cannot see the native mount.
  total: ?Summary,
  mount: ?Summary,
}>;

type WorkloadResult = Readonly<{
  workload: string,
  environment: string,
  steps: ReadonlyArray<StepResult>,
}>;

function nextFrame(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => resolve()));
}

async function runWorkload(
  workload: Workload,
  controller: StageController,
  timer: Timer,
  isCancelled: () => boolean,
): Promise<?WorkloadResult> {
  const samples = workload.steps.map(() => ({
    total: [] as Array<number>,
    commit: [] as Array<number>,
    mount: [] as Array<number>,
  }));

  for (let cycle = 0; cycle < WARMUP_CYCLES + MEASURED_CYCLES; cycle++) {
    for (let index = 0; index < workload.steps.length; index++) {
      await nextFrame();
      if (isCancelled()) {
        return null;
      }
      const mounted = timer.waitForMount();
      const start = performance.now();
      controller.apply(workload.steps[index]);
      const {committedAt, mountedAt} = await mounted;
      if (cycle >= WARMUP_CYCLES) {
        samples[index].commit.push(committedAt - start);
        if (mountedAt != null) {
          samples[index].total.push(mountedAt - start);
          samples[index].mount.push(mountedAt - committedAt);
        }
      }
    }
  }

  logBenchmarkResult(`layout/${workload.key}`, {
    measuresMount: timer.measuresMount,
    warmupCycles: WARMUP_CYCLES,
    measuredCycles: MEASURED_CYCLES,
    steps: workload.steps.map((step, index) => ({
      name: step.name,
      ...samples[index],
    })),
  });

  return {
    workload: workload.title,
    environment: describeEnvironment(),
    steps: workload.steps.map((step, index) => ({
      name: step.name,
      commit: summarize(samples[index].commit),
      total: timer.measuresMount ? summarize(samples[index].total) : null,
      mount: timer.measuresMount ? summarize(samples[index].mount) : null,
    })),
  };
}

function LayoutBenchmark(): React.Node {
  const [timer] = useState(createTimer);
  const controllerRef = useRef<?StageController>(null);
  const cancelledRef = useRef(false);
  const [running, setRunning] = useState<?string>(null);
  const [error, setError] = useState<?string>(null);
  const [results, setResults] = useState<ReadonlyArray<WorkloadResult>>([]);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      timer.disconnect();
    };
  }, [timer]);

  const run = useCallback(
    (workload: Workload) => {
      const controller = controllerRef.current;
      if (controller == null) {
        return;
      }
      setRunning(workload.title);
      setError(null);
      runWorkload(workload, controller, timer, () => cancelledRef.current)
        .then(result => {
          if (result != null) {
            setResults(previous => [result, ...previous]);
          }
        })
        .catch((e: Error) => {
          setError(e.message);
        })
        .finally(() => {
          if (!cancelledRef.current) {
            setRunning(null);
          }
        });
    },
    [timer],
  );

  return (
    <View>
      <RNTesterText style={styles.message}>
        {__DEV__
          ? 'Debug build: use a Release build for numbers you report.'
          : `Each run: ${WARMUP_CYCLES} warm-up and ${MEASURED_CYCLES} measured cycles. Raw samples are logged with the [RNTesterBenchmark] prefix.`}
      </RNTesterText>
      {timer.measuresMount ? null : (
        <RNTesterText style={styles.message}>
          IntersectionObserver is off, so only the commit (render, shadow tree
          commit and layout) is timed. Turn on the
          enableIntersectionObserverByDefault feature flag to time the native
          mount.
        </RNTesterText>
      )}
      <View style={styles.buttons}>
        {WORKLOADS.map(workload => (
          <Button
            key={workload.key}
            title={workload.title}
            disabled={running != null}
            onPress={() => run(workload)}
          />
        ))}
      </View>
      {running != null ? (
        <RNTesterText
          style={styles.message}>{`Running: ${running}`}</RNTesterText>
      ) : null}
      {error != null ? (
        <RNTesterText style={styles.error}>{error}</RNTesterText>
      ) : null}
      <Stage timer={timer} controllerRef={controllerRef} />
      {results.map((result, index) => (
        <ResultTable key={results.length - index} result={result} />
      ))}
    </View>
  );
}

function ResultTable({result}: Readonly<{result: WorkloadResult}>): React.Node {
  return (
    <View style={styles.result}>
      <RNTesterText style={styles.resultTitle}>
        {`${result.workload} (${result.environment})`}
      </RNTesterText>
      <RNTesterText variant="label">
        {result.steps.some(step => step.total != null)
          ? 'Median ms [p25 to p75]. Total = commit + mount.'
          : 'Median ms [p25 to p75].'}
      </RNTesterText>
      {result.steps.map(step => (
        <View key={step.name} style={styles.resultRow}>
          <RNTesterText selectable={true} style={styles.resultStep}>
            {step.name}
          </RNTesterText>
          <RNTesterText
            selectable={true}
            style={styles.resultValues}
            testID={`${result.workload}: ${step.name}`}>
            {[
              step.total != null ? `total ${formatSummary(step.total)}` : null,
              `commit ${formatSummary(step.commit)}`,
              step.mount != null ? `mount ${formatSummary(step.mount)}` : null,
            ]
              .filter(Boolean)
              .join('\n')}
          </RNTesterText>
        </View>
      ))}
    </View>
  );
}

function formatSummary(summary: Summary): string {
  return `${formatNumber(summary.median)} [${formatNumber(
    summary.p25,
  )} to ${formatNumber(summary.p75)}]`;
}

const styles = StyleSheet.create({
  message: {
    padding: 10,
  },
  error: {
    padding: 10,
    color: 'red',
  },
  buttons: {
    gap: 8,
    paddingHorizontal: 10,
  },
  sentinel: {
    width: 1,
    height: 1,
  },
  stage: {
    width: STAGE_SIZE,
    height: STAGE_SIZE,
    alignSelf: 'center',
    overflow: 'hidden',
    backgroundColor: 'white',
  },
  feedRow: {
    flexDirection: 'row',
    padding: 8,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ccc',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#5b8def',
  },
  feedBody: {
    flex: 1,
    gap: 2,
  },
  feedAuthor: {
    fontWeight: 'bold',
    color: 'black',
  },
  feedText: {
    color: '#333',
  },
  feedFooter: {
    flexDirection: 'row',
    gap: 12,
  },
  feedMeta: {
    fontSize: 12,
    color: '#666',
  },
  treeColumn: {
    flex: 1,
    flexDirection: 'column',
  },
  treeRow: {
    flex: 1,
    flexDirection: 'row',
  },
  treeLeaf: {
    flex: 1,
    margin: 0.5,
    backgroundColor: '#5b8def',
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
  resultStep: {
    flex: 1,
  },
  resultValues: {
    flex: 2,
    fontVariant: ['tabular-nums'],
  },
});
