module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.ts'],
  setupFiles: ['<rootDir>/tests/setupEnv.ts'],
  forceExit: true,
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true
};
