# A350 Walkaround

[Open the exhibit](https://hazzsaeedharis.github.io/a350-walkaround/)

Explore the Airbus A350 from four exterior viewpoints: the flight deck windows, curved wingtip, Rolls-Royce Trent XWB, and composite fuselage. Select a numbered marker or tour card, or choose **Start the walkaround**. **Overview** restores the whole aircraft. Drag or use the arrow keys on the focused aircraft to rotate. Scroll, pinch, or use the zoom buttons to change distance.

The tour uses local assets, draws on demand, and respects reduced-motion preferences. Devices without WebGL 2 can follow the same tour with stills. This independent educational exhibit depicts the A350 family. The model publisher does not identify a specific variant.

## Run locally

Requires Node.js 24 or newer.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite (normally http://127.0.0.1:5176/). Run `npm test` to check marker positions against the aircraft geometry, then `npm run build` for the static production site. Use `npm run preview` to serve the build locally.

## Publishing

Run `npm run deploy` from the checked-out source on `main`. It runs the tests, builds the site, then publishes the resulting files to the `gh-pages` branch. In repository Settings → Pages, use **Deploy from a branch** and select **gh-pages / (root)**.

## Credits

The unmodified [A350 model by amvlab](https://github.com/amvlab/aircraft-models/tree/91d835e8e851b2317fe79af291c9fed6153fd525) and the exhibit’s five still renderings of it are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original license is included beside the model. The stills use new camera angles, lighting and backgrounds.

Exhibit text draws on the [Airbus A350 family](https://www.airbus.com/en/products-services/commercial-aircraft/passenger-aircraft/a350-family), [Airbus on aerospace materials](https://www.airbus.com/en/newsroom/news/2016-10-advancing-aerospace-materials), and [Rolls-Royce on the Trent XWB](https://www.rolls-royce.com/media/press-releases/2018/04-02-2018-rr-trent-xwb-97-prepares-for-entry-into-service.aspx).
