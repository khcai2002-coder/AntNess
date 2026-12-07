import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAutomationStatusSnapshot,
  buildChromeExtensionFiles,
  buildZipUint8Array,
  resolveProviderChannel,
} from './automationBridge';

test('resolveProviderChannel picks local_cli first in auto mode, then browser_extension, then manual_relay', () => {
  assert.equal(
    resolveProviderChannel({
      providerId: 'claude',
      preferred: 'auto',
      cliDetected: true,
      webTabReady: true,
    }),
    'local_cli'
  );
  assert.equal(
    resolveProviderChannel({
      providerId: 'claude',
      preferred: 'auto',
      cliDetected: false,
      webTabReady: true,
    }),
    'browser_extension'
  );
  assert.equal(
    resolveProviderChannel({
      providerId: 'claude',
      preferred: 'auto',
      cliDetected: false,
      webTabReady: false,
    }),
    'manual_relay'
  );
  assert.equal(
    resolveProviderChannel({
      providerId: 'claude',
      preferred: 'browser_extension',
      cliDetected: true,
      webTabReady: true,
    }),
    'browser_extension'
  );
});

test('buildAutomationStatusSnapshot merges host server CLIs, local daemon CLIs, and extension tabs', () => {
  const snap = buildAutomationStatusSnapshot({
    checkedAt: '2026-12-07T12:00:00Z',
    preferredChannel: 'auto',
    localServerCliReachable: true,
    serverDetectedClis: { gemini: true },
    localDaemonReachable: true,
    daemonDetectedClis: { claude: true },
    extensionInstalled: true,
    extensionVersion: '1.0.0',
    detectedWebTabs: { chatgpt: true, claude: true },
  });

  assert.equal(snap.providers.gemini?.activeChannel, 'local_cli');
  assert.equal(snap.providers.claude?.activeChannel, 'local_cli');
  assert.equal(snap.providers.chatgpt?.activeChannel, 'browser_extension');
  assert.equal(snap.providers.perplexity?.activeChannel, 'manual_relay');
  assert.equal(snap.extensionInstalled, true);
});

test('buildChromeExtensionFiles and buildZipUint8Array produce a valid PKZIP archive with MV3 manifest', () => {
  const files = buildChromeExtensionFiles();
  assert.equal(files.length, 5);
  const manifest = JSON.parse(
    files.find((f) => f.filename === 'manifest.json')!.content
  ) as { manifest_version: number; permissions: string[] };
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.permissions.includes('tabs'));

  const zipBytes = buildZipUint8Array(files);
  // PKZIP local file header magic: 0x50 0x4b 0x03 0x04
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);
  // End of Central Directory signature near the end
  assert.equal(zipBytes[zipBytes.length - 22], 0x50);
  assert.equal(zipBytes[zipBytes.length - 21], 0x4b);
  assert.equal(zipBytes[zipBytes.length - 20], 0x05);
  assert.equal(zipBytes[zipBytes.length - 19], 0x06);
});
