// Test-only fixture. Runtime and production never import this module.
process.env.JWT_SECRET ||= 'public-test-only-jwt-secret-not-for-deployment';
