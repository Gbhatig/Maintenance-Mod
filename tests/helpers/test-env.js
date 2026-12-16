// Preloaded by `npm test`. Route tests call handlers without a session, so they
// run with sign-in off unless a test switches it on (sign-in is on by default in the app).
if (process.env.AUTH_ENFORCE === undefined) process.env.AUTH_ENFORCE = 'false';
