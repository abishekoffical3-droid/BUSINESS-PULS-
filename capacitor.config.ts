import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.businessplus.app',
  appName: 'Business Plus',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
