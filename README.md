# mock-hub

A local site for simple design mocks. Each folder in `mocks/` shows up in the sidebar.

## Run
`npm start`, then open http://localhost:4400. Needs Node 20 or newer, no packages.

## Publish
Every push to `main` publishes the site to GitHub Pages. `npm run build` makes the same static version in `dist/`.

## Add a mock
Copy `mocks/_template` to `mocks/your-name` and edit it.
