// Extends app.json. When building the website for GitHub Pages, the deploy workflow sets
// EXPO_BASE_URL=/calories-from-photo so links and files resolve under that sub-path.
// Local development and the iPhone app don't set it, so they're unaffected.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
