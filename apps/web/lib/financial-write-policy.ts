// Vercel releases are read-only for spending and provider transactions.
// The operator must separately authorize a future release to change this policy.
export function financialWritesBlocked(environment = process.env) {
  return environment.VERCEL === '1' || Boolean(environment.VERCEL_ENV);
}
