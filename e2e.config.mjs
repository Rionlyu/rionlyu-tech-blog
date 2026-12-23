import { defineConfig } from 'e2e';
import { web } from '@e2e-dev/web';

// Always launch a new, loopback-only process. Never reuse a live webhook.
const server = process.env.E2E_DOCKER === '1' ? {
  // Linux CI: the app still binds only to 127.0.0.1, on the runner's chosen port.
  executable: 'docker',
  args: ['run', '--rm', '--network=host', '--read-only', '--cap-drop=ALL',
    '--security-opt=no-new-privileges', '-e', 'ENVIRONMENT', '-e', 'PORT',
    '-e', 'CANONICAL_ORIGIN', '-e', 'CONTACT_PROVIDER', 'rionlyu-blog:ci'],
} : { executable: './bin/blog' };

const app = {
  url: 'http://127.0.0.1:0',
  command: {
    ...server,
    env: {
      ENVIRONMENT: 'test', PORT: '{port}', CANONICAL_ORIGIN: 'http://127.0.0.1:{port}',
      CONTACT_PROVIDER: 'devnull',
    },
  },
};

export default defineConfig({
  tests: 'tests/**/*.e2e.mjs',
  targets: [
    { name: 'phone', engine: web({ viewport: { width: 390, height: 844 } }), app },
    { name: 'desktop', engine: web({ viewport: { width: 1440, height: 900 } }), app },
  ],
});
