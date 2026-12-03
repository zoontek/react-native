/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * @format
 */

import type {E2EConfig} from 'e2e';

import {mobile} from '@e2e-dev/mobile';

export default {
  targets: [
    {
      name: 'ios',
      engine: mobile({
        platform: 'ios',
        // A simulator name or UDID. Without it, e2e uses the booted simulator.
        device: process.env.E2E_IOS_DEVICE,
      }),
      // The Debug and Release builds of RNTester both use this bundle id.
      app: {bundleId: 'com.meta.RNTester.localDevelopment'},
    },
    {
      name: 'android',
      engine: mobile({
        platform: 'android',
        // An emulator name or adb serial. Without it, e2e uses the running device.
        device: process.env.E2E_ANDROID_DEVICE,
      }),
      app: {bundleId: 'com.facebook.react.uiapp'},
    },
  ],
  workers: 1,
  // The 5,461-view workload can take minutes in a Debug build.
  timeout: 1_800_000,
} satisfies E2EConfig;
