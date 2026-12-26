// The phones Revyl opens in the cloud for verify/*.mts.
import { defineConfig } from '@revyl/verify';

export default defineConfig({
  targets: {
    safari: { platform: 'ios', app: { bundleId: 'com.apple.mobilesafari' } },
    settings: { platform: 'ios', app: { bundleId: 'com.apple.Preferences' } },
  },
});
