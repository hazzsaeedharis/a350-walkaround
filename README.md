# A350 Walkaround

[Open the exhibit](https://hazzsaeedharis.github.io/a350-walkaround/)

Explore a FlightGear Airbus A350-900 on a sunset apron or in a photographed hangar. The 4.9 MB aircraft contains 74,462 triangles from 137 original mesh objects and uses the F-WXWB exterior texture.

- **Walkaround:** four guided close-ups, free orbit, zoom and keyboard camera controls. Devices without WebGL 2 have an illustrated tour.
- **Exploded view on the homepage:** switch it on to separate all 12 assemblies and expose their connected sections over the apron or in the hangar. Drag the adjacent slider for a partial reveal, or switch it off to reassemble. Pick a separated assembly to inspect it.
- **Parts inspector:** the assembly slider moves 12 groups. Fine separation spreads 823 connected sections of the exterior mesh within those groups. Click through assembly → modeled piece → individual geometry, or use the selectors. **Explore fan blades** opens the 22 separated blades of the port fan. Select an individual blade, windshield pane or gear section to fit it to the camera. The paths illustrate the source geometry and its arrangement.
- **Fullscreen:** expand any mode with the toolbar button, hide the controls for a clear view, and use **Exit fullscreen** or Escape to return. Embedded browsers and devices without the Fullscreen API use the available viewport.
- **Free flight:** enter an airborne chase view over a flat Landsat mosaic of the Molokaʻi area. Use arrow keys or on-screen controls for pitch and bank, adjust throttle, pause or restart. Speed, altitude and heading respond to a simplified coordinated-turn model. This sandbox does not reproduce Airbus flight laws, cockpit procedures, terrain elevation or landing performance.

The airfield uses photographed sky lighting, clear-coated aircraft paint, normal-mapped pavement and a low-resolution planar reflection. The static exhibit bundles its assets, renders the inspection views on demand, and skips camera transitions for reduced motion.

## Run locally

Requires Node.js 24 or newer.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite (normally http://127.0.0.1:5176/). Run `npm test` to check marker positions against the aircraft geometry, then `npm run build` for the static production site. Use `npm run preview` to serve the build locally.

## Publishing

With the production preview running, use `npx playwright install chromium` once and `npm run test:fullscreen` to check phone, tablet and desktop layouts. Pass the Pages address after `--` to run the same checks against a deployment.

Run `npm run deploy` from the checked-out source on `main`. It runs the tests, builds the site, then publishes the resulting files to the `gh-pages` branch. In repository Settings → Pages, use **Deploy from a branch** and select **gh-pages / (root)**.

## Credits

The aircraft source is the [FlightGear A350XWB project](https://github.com/FGMEMBERS/A350XWB/tree/04da937ab1ba0b07dabfd71d91aa33eb38316b90) by Sbyx, Jormappapa and contributors (2015, GPL v2 or later). The [editable source, textures and notices](public/model/flightgear-source.zip) and [license](public/model/FlightGear-COPYING.txt) accompany the converted model. To reproduce it, run `python3 scripts/prepare_aircraft.py` with NumPy installed. The conversion triangulates the AC3D mesh, converts its coordinate frame and UVs, reconstructs smooth normals, assigns material finishes, and groups faces for inspection. Stills are renderings of the converted model.

The sunset apron uses [Industrial Sunset (Pure Sky)](https://polyhaven.com/a/industrial_sunset_puresky) by Sergej Majboroda and Jarod Guest and [Clean Asphalt](https://polyhaven.com/a/clean_asphalt) from Poly Haven, both CC0. The optional hangar uses [Hangar Interior by Poly Haven](https://polyhaven.com/a/hangar_interior) under CC0, with a bundled 1K HDR for lighting and a reduced-resolution photograph for the backdrop. The flight scenery is cropped, scaled and edge-blended from the [2023 NASA/USGS Landsat mosaic of Molokaʻi and Lānaʻi](https://science.nasa.gov/mission/landsat/landsat-images/).

Aircraft reference: [Airbus family facts and figures](https://www.airbus.com/sites/default/files/2025-11/Airbus-A350-Family-Facts-and-Figures%20November%202025.pdf), [Airbus on aerospace materials](https://www.airbus.com/en/newsroom/news/2016-10-advancing-aerospace-materials), and [Rolls-Royce on the Trent XWB](https://www.rolls-royce.com/media/press-releases/2018/04-02-2018-rr-trent-xwb-97-prepares-for-entry-into-service.aspx).
