// Generates (or regenerates) the Android app project in android/ from
// android/twa-manifest.json, using Google's Bubblewrap library.
//
//   node scripts/android-generate.cjs [iconBaseUrl]
//
// Bubblewrap downloads the icons while generating. iconBaseUrl defaults to the
// live site; pass a local server (e.g. http://localhost:4173) when the icons are
// not deployed yet. The saved twa-manifest.json always keeps the live URLs.
//
// Needs @bubblewrap/core (installed outside the repo in ~/.bubblewrap/cli) and
// ~/.bubblewrap/config.json with jdkPath + androidSdkPath. See docs/android/PLAY_STORE.md.
const path = require('path');
const os = require('os');
const fs = require('fs');

const core = require(path.join(os.homedir(), '.bubblewrap', 'cli', 'node_modules', '@bubblewrap', 'core'));
const { TwaManifest, TwaGenerator, ConsoleLog } = core;

const root = path.join(__dirname, '..');
const androidDir = path.join(root, 'android');
const manifestFile = path.join(androidDir, 'twa-manifest.json');
const iconBase = (process.argv[2] || '').replace(/\/$/, '');

(async () => {
  const saved = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const forBuild = { ...saved };
  if (iconBase) {
    for (const k of ['iconUrl', 'maskableIconUrl', 'monochromeIconUrl']) {
      if (saved[k]) forBuild[k] = iconBase + new URL(saved[k]).pathname;
    }
  }
  const twa = new TwaManifest(forBuild);
  const errors = twa.validate();
  if (errors) throw new Error(`twa-manifest.json: ${errors}`);
  await new TwaGenerator().createTwaProject(androidDir, twa, new ConsoleLog('android'));
  // Keep the live icon URLs in the saved manifest.
  fs.writeFileSync(manifestFile, JSON.stringify(saved, null, 2) + '\n');
  console.log('Android project generated in android/');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
