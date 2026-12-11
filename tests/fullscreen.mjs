import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://127.0.0.1:4176/";
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  for (const [width, height] of [[320, 568], [568, 320], [844, 390], [768, 1024], [1366, 768], [2560, 1080], [3008, 1138]]) {
    const viewport = { width, height };
    const page = await browser.newPage({ viewport, screen: viewport, deviceScaleFactor: width === 3008 ? 2 : 1, reducedMotion: "reduce" });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const faults = [];
    page.on("pageerror", (e) => faults.push(e.message));
    try {
      if (width === 768) {
        await page.addInitScript(() => {
          // Observe the main render pass after nested apron reflection passes finish.
          window.__THREE_DEVTOOLS__ = new EventTarget();
          window.__THREE_DEVTOOLS__.addEventListener("observe", ({ detail: renderer }) => {
            if (!renderer.isWebGLRenderer) return;
            const render = renderer.render.bind(renderer);
            renderer.render = (scene, camera) => {
              render(scene, camera);
              const wing = scene.getObjectByName("wingsL");
              if (wing) window.aircraftFrame = { aircraft: wing.parent, camera };
            };
          });
        });
      }
      if (width === 320) {
        await page.addInitScript(() => { Element.prototype.requestFullscreen = undefined; });
      }
      await page.goto(url);
      await page.waitForFunction(() => !document.querySelector(".explosion-switch")?.disabled &&
        document.querySelector(".model-host canvas"));
      assert.equal((await page.locator(".stage").boundingBox()).width, width, "The initial exhibit fills the browser width");
      await button("Enter fullscreen").click();
      const dialog = page.getByRole("dialog", { name: "A350 explorer" });
      await dialog.waitFor();
      const bounds = await dialog.boundingBox();
      assert.deepEqual(bounds, { x: 0, y: 0, width, height });
      if (width === 320) assert.equal(await page.evaluate(() => document.fullscreenElement), null);
      else await page.waitForFunction(() => document.fullscreenElement === document.querySelector(".exhibit"));

      const toggle = dialog.getByRole("switch", { name: "Exploded view" });
      await toggle.click();
      assert.ok(await toggle.isChecked());
      if (width === 768) {
        await page.waitForFunction(() => window.aircraftFrame?.aircraft.getObjectByName("wingsL").position.length() > 0);
        const inFrame = await page.evaluate(() => {
          const { aircraft, camera } = window.aircraftFrame;
          const point = camera.position.clone();
          const panel = document.querySelector(".intro").getBoundingClientRect();
          const stage = document.querySelector(".stage").getBoundingClientRect();
          const leftEdge = 2 * (panel.right - stage.left) / stage.width - 1;
          let visible = true;
          aircraft.traverseVisible(mesh => {
            if (!mesh.isMesh || !mesh.material.opacity) return;
            const positions = mesh.geometry.attributes.position;
            for (let i = 0; i < positions.count; i++) {
              point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(camera);
              if (point.x < leftEdge || point.x > 1 || Math.abs(point.y) > 1) visible = false;
            }
          });
          return visible;
        });
        assert.ok(inFrame, "Every separated part must fit beside the tablet controls");
      }
      await button("Hide controls").click();
      assert.ok(await toggle.isHidden());
      await button("Show controls").click();
      assert.ok(await toggle.isChecked());

      await button("Parts inspector").click();
      const panel = dialog.locator(".intro");
      assert.ok(await panel.evaluate(e => e.scrollWidth <= e.clientWidth + 1));
      if (await panel.evaluate(e => e.scrollHeight > e.clientHeight + 1)) {
        const { x, y } = await panel.boundingBox();
        await page.mouse.move(x + 7, y + 12);
        await page.mouse.wheel(0, 250);
        await page.waitForFunction(() => document.querySelector(".intro").scrollTop > 0);
      }
      await button("Explore fan blades").click();
      await dialog.getByRole("combobox", { name: "Inspect geometry" }).selectOption({ label: "Fan blade 11" });
      if (width === 844) {
        const session = await page.context().newCDPSession(page);
        await session.send("Emulation.setDeviceMetricsOverride", {
          ...viewport, screenWidth: width, screenHeight: height, mobile: false, deviceScaleFactor: 2,
        });
        await button("Zoom in").click();
        await page.waitForFunction(() => {
          const canvas = document.querySelector(".model-host canvas");
          return devicePixelRatio === 2 && canvas.width === canvas.clientWidth * 2;
        });
      }
      if (width === 320) await page.keyboard.press("Escape");
      else await button("Exit fullscreen").click();
      await dialog.waitFor({ state: "hidden" });
      assert.ok(await button("Enter fullscreen").evaluate(e => e === document.activeElement));
      if (width === 3008) {
        await button("Free flight").click();
        await button("Enter fullscreen").click();
        await dialog.waitFor();
        await page.waitForFunction(() => document.fullscreenElement && document.activeElement?.tagName === "CANVAS");
        const pixels = await page.locator("canvas").evaluate(canvas => canvas.width * canvas.height);
        assert.ok(pixels <= 3840 * 2160, "Large displays stay within the rendering budget");
        const throttle = page.getByRole("slider", { name: "Throttle" });
        await throttle.focus();
        await page.keyboard.press("ArrowRight");
        assert.equal(await throttle.inputValue(), "46");
        await button("Hide controls").focus();
        const startY = await page.evaluate(() => window.scrollY);
        await page.keyboard.down("ArrowRight");
        await page.keyboard.down("ArrowUp");
        try {
          await page.waitForFunction(() => {
            const values = document.querySelectorAll(".flight-hud span");
            return Number(values[1].textContent.replace(/\D/g, "")) > 5590 &&
              Number(values[2].textContent.replace(/\D/g, "")) > 90;
          });
        } finally {
          await page.keyboard.up("ArrowUp");
          await page.keyboard.up("ArrowRight");
        }
        assert.equal(await page.evaluate(() => window.scrollY), startY);
        await button("Exit fullscreen").click();
        assert.equal((await page.locator(".stage").boundingBox()).width, width);
      }
      assert.deepEqual(faults, []);
      console.log(`Passed fullscreen at ${width} × ${height}`);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
