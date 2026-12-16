const { build } = require('../package.json');

module.exports = {
  ...build,
  directories: { output: 'dist-standalone' },
  extraResources: [{ from: 'standalone-resources', to: 'standalone' }],
  mac: {
    ...build.mac,
    minimumSystemVersion: '13.0',
    signIgnore: ['Resources/standalone/vfkit$'],
  },
};
