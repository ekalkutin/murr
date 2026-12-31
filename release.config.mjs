// The default preset ignores `feat!:`, which commitlint accepts.
const preset = 'conventionalcommits';

/** @type {import('semantic-release').GlobalConfig} */
export default {
  branches: ['master'],
  plugins: [
    ['@semantic-release/commit-analyzer', { preset }],
    ['@semantic-release/release-notes-generator', { preset }],
    [
      '@semantic-release/github',
      {
        // release.yml publishes the draft once every installer is uploaded.
        draftRelease: true,
        successComment: false,
        failComment: false,
        releasedLabels: false,
      },
    ],
  ],
};
