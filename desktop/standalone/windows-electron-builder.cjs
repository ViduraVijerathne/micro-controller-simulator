const { build } = require('../package.json');
module.exports = {
  ...build,
  directories: { output: 'dist-windows-standalone' },
  extraMetadata: { main: 'windows-main.cjs' },
  files: ['windows-main.cjs', 'windows-standalone.cjs', 'standalone.cjs', 'runtime.cjs', 'package.json'],
  extraResources: [{ from: 'windows-standalone-resources', to: 'standalone' }],
  win: { target: ['dir'], executableName: 'WellassaRobotic IDE', signAndEditExecutable: false },
};
