# Le Bistrot

React and TypeScript restaurant website. Source code and setup instructions are in [le-bitstrot](./le-bitstrot/README.md).

```sh
cd le-bitstrot
npm install
npm run dev
```

## GitHub Pages

The deployment workflow builds `le-bitstrot` and publishes `dist` to:
https://raposoyuri94-star.github.io/Le-Bistrot/

In the GitHub repository, open **Settings > Pages** and select **GitHub Actions** as the source. Push the changes to `main`, or run **Deploy GitHub Pages** from the Actions tab. Subsequent pushes to `main` deploy automatically.

## Development and review

See [project guides](./le-bitstrot/docs/README.md) for bookings, staff access, menu editing, analytics and security. Run npm test and npm run build inside le-bitstrot. Pull requests and pushes run automated validation.
