This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Development preview — Common Ground

This branch has the first responsive browse and meat-share estimation milestone.
Run `npm ci`, `npm run build`, `npm run lint`, and `node --test tests/meat-estimator.test.mjs`.

The public feed intentionally starts empty. The legacy `listings` table and
sample data are not used as public listings. The server-side
`BULLETIN_PUBLIC_FEED_ENABLED` flag must remain unset until the dedicated
`bulletin_public_feed` view, seller verification, uploaded photo storage,
moderation, expiry and row-level access policies have been reviewed and
implemented. Do not enable it against prototype data. No database migration or
production setting change is included in this milestone.

The meat-share calculator is an educational estimate. It does not save weights,
issue a quote, or process payments. Account registration, seller posting,
saved listings, and messaging are marked as pending; this preview is not a
production marketplace.

The Meat Shares tile temporarily reuses the existing live-farm-animal photo rather than the old cut-meat image. Final beef and mixed livestock category artwork will be supplied separately.
