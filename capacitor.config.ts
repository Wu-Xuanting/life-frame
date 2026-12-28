import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lifeframe.app',
  appName: 'Liframe',
  webDir: 'dist',
  backgroundColor: '#F4F5F7',
  android: {
    allowMixedContent: false,
  },
};

export default config;
