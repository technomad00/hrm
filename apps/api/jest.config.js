module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testRegex: '(test/.*\\.e2e-spec|src/.*\\.spec)\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  moduleFileExtensions: ['js', 'json', 'ts'],
  maxWorkers: 1,
};
