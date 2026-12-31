# PackageHub Library Store

The web catalog and catalog API on [packagehub.dev](https://packagehub.dev): one Cloudflare Worker with a D1 database, on the free plan.

- How it works, seeding and deploying: [apps/docs/content/docs/library-store.mdx](../docs/content/docs/library-store.mdx)
- API: [apps/docs/content/docs/catalog-api.mdx](../docs/content/docs/catalog-api.mdx)
- Deep links into Library Toolbox: [apps/docs/content/docs/deep-links.mdx](../docs/content/docs/deep-links.mdx)
- Environment variables (names only): [docs/environment-variables.adoc](../../docs/environment-variables.adoc)

```text
npm install
npm test
node scripts/seed.mjs --apply local
npm run deploy
```
