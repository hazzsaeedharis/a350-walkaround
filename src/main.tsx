import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Plus,
  Minus,
  RotateCcw,
  BookOpen,
  Move,
  X,
} from "lucide-react";
import { stops, num, airbus, engineSource } from "./tour";
import { assemblies, pieceLabel } from "./assemblies";
import type { createViewer } from "./viewer";
import "./style.css";
const img = (id: string) => import.meta.env.BASE_URL + "images/" + id + ".webp";
function App() {
  const [active, setActive] = useState(-1),
    [status, setStatus] = useState<"loading" | "ready" | "still">("loading");
  const host = useRef<HTMLDivElement>(null),
    pins = useRef<(HTMLButtonElement | null)[]>([]),
    viewer = useRef<ReturnType<typeof createViewer> | null>(null),
    selected = useRef(-1),
    credits = useRef<HTMLDialogElement>(null),
    section = useRef<HTMLElement>(null);
  const [mode, setMode] = useState<"walk" | "parts" | "flight">("walk"),
    [spread, setSpread] = useState(0.65),
    [part, setPart] = useState(""),
    [piece, setPiece] = useState(""),
    [paused, setPaused] = useState(false),
    [throttle, setThrottle] = useState(45);
  const [hud, setHud] = useState({
    knots: 237,
    feet: 5577,
    heading: 90,
    ended: false,
  });
  function inspection(amount: number, key: string, name = "") {
    setSpread(amount);
    setPart(key);
    setPiece(name);
    viewer.current?.parts(amount, key, name);
  }
  function switchMode(next: typeof mode) {
    setMode(next);
    viewer.current?.changeMode(next);
    if (next === "parts") inspection(spread, part, piece);
    if (next === "flight") {
      setPaused(false);
      setThrottle(45);
      viewer.current?.focus();
    }
  }
  const stop = stops[active];
  useEffect(() => {
    let mounted = true;
    function still() {
      if (mounted) {
        viewer.current?.dispose();
        viewer.current = null;
        setStatus("still");
        setMode("walk");
      }
    }
    import("./viewer")
      .then(({ createViewer }) => {
        if (!mounted) return;
        viewer.current = createViewer(
          host.current!,
          pins.current as HTMLButtonElement[],
          () => {
            if (mounted) setStatus("ready");
          },
          still,
          (key, name) => {
            setPart(key);
            setPiece(name);
            viewer.current?.isolate(key, name);
          },
          setHud,
        );
        viewer.current.pose(selected.current, false);
      })
      .catch(still);
    return () => {
      mounted = false;
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, []);
  function choose(i: number, scroll = false) {
    if (mode !== "walk") switchMode("walk");
    selected.current = i;
    setActive(i);
    viewer.current?.pose(i);
    if (scroll) {
      section.current?.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
      section.current?.focus({ preventScroll: true });
    }
  }
  return (
    <>
      <a className="skip" href="#stops">
        Skip to tour stops
      </a>
      <header>
        <div className="brand">
          <svg aria-hidden="true" viewBox="0 0 40 40">
            <path
              fill="currentColor"
              d="m3 30 14-23h6L9 30zm13 0 9-16 8 16h-7l-2-5-3 5z"
            />
          </svg>
          <strong>PDM</strong>
          <span className="separator" />
          <span>Aviation</span>
        </div>
        <button
          className="sources"
          onClick={() => credits.current?.showModal()}
        >
          <BookOpen size={15} /> Exhibit notes
        </button>
      </header>
      <main>
        <nav className="modes" aria-label="Aircraft experience">
          {(
            [
              ["walk", "Walkaround"],
              ["parts", "Exploded view"],
              ["flight", "Free flight"],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              aria-pressed={mode === id}
              disabled={id !== "walk" && status !== "ready"}
              onClick={() => switchMode(id)}
            >
              {name}
            </button>
          ))}
        </nav>
        <section
          className="hangar"
          ref={section}
          tabIndex={-1}
          aria-label="Aircraft walkaround"
        >
          {mode === "parts" ? (
            <div className="intro lab">
              <div className="kicker">
                <span className="rule" />
                Airframe assembly
              </div>
              <h1 className="feature-title">Exploded view</h1>
              <p className="lede">
                {part
                  ? assemblies[part].note
                  : "Pull the A350 apart to see its structure. Select any visible assembly to inspect it on its own."}
              </p>
              <label>
                Separation <output>{Math.round(spread * 100)}%</output>
                <input
                  aria-label="Assembly separation"
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(spread * 100)}
                  onChange={(e) =>
                    inspection(+e.target.value / 100, part, piece)
                  }
                />
              </label>
              <label>
                Inspect assembly
                <select
                  value={part}
                  onChange={(e) => inspection(spread, e.target.value)}
                >
                  <option value="">All 12 assemblies</option>
                  {Object.entries(assemblies).map(([id, a]) => (
                    <option key={id} value={id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
              {part && (
                <label>
                  Inspect modeled piece
                  <select
                    value={piece}
                    onChange={(e) => inspection(spread, part, e.target.value)}
                  >
                    <option value="">Entire assembly</option>
                    {viewer.current?.objects(part).map((id) => (
                      <option key={id} value={id}>
                        {pieceLabel(id)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button className="secondary" onClick={() => inspection(0, "")}>
                Reassemble aircraft
              </button>
            </div>
          ) : mode === "flight" ? (
            <div className="intro lab">
              <div className="kicker">
                <span className="rule" />
                Flight sandbox
              </div>
              <h1 className="feature-title">Free flight</h1>
              <p className="lede">
                Fly over Hawaiian island imagery. Hold the controls to climb,
                descend or bank. Release to level out.
              </p>
              <label>
                Throttle <output>{throttle}%</output>
                <input
                  aria-label="Throttle"
                  type="range"
                  min="0"
                  max="100"
                  value={throttle}
                  onChange={(e) => {
                    setThrottle(+e.target.value);
                    viewer.current?.throttle(+e.target.value / 100);
                  }}
                />
              </label>
              <div className="steer">
                {[
                  ["up", "↑ Climb"],
                  ["down", "↓ Descend"],
                  ["left", "← Left bank"],
                  ["right", "→ Right bank"],
                ].map(([key, title]) => (
                  <button
                    key={key}
                    disabled={paused || hud.ended}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      viewer.current?.command(key, true);
                    }}
                    onLostPointerCapture={() =>
                      viewer.current?.command(key, false)
                    }
                    onKeyDown={(e) => {
                      if (["Enter", " "].includes(e.key)) {
                        e.preventDefault();
                        viewer.current?.command(key, true);
                      }
                    }}
                    onKeyUp={() => viewer.current?.command(key, false)}
                    onBlur={() => viewer.current?.command(key, false)}
                  >
                    {title}
                  </button>
                ))}
              </div>
              <div className="actions">
                <button
                  className="secondary"
                  disabled={hud.ended}
                  onClick={() => {
                    setPaused(!paused);
                    viewer.current?.pause(!paused);
                  }}
                >
                  {paused ? "Resume flight" : "Pause flight"}
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    setPaused(false);
                    setThrottle(45);
                    viewer.current?.restart();
                  }}
                >
                  Restart
                </button>
              </div>
              <small>
                Simplified flight dynamics. Arrow keys work when the aircraft
                view has focus.
              </small>
            </div>
          ) : (
            <div className="intro" aria-live="polite">
              <div className="kicker">
                <span className="rule" />
                {stop
                  ? "Walkaround / " + num(active) + " of 04"
                  : "Aircraft walkaround"}
              </div>
              {stop ? (
                <>
                  <p className="aircraft-tag">Airbus A350</p>
                  <h1 className="feature-title">{stop.title}</h1>
                </>
              ) : (
                <h1>
                  Airbus <span>A350</span>
                </h1>
              )}
              <p className="lede">
                {stop
                  ? stop.body
                  : "Walk around the A350-900, separate its assemblies, or fly it over the Hawaiian coast."}
              </p>
              {stop ? (
                <div className="tour-buttons">
                  <button
                    className="primary"
                    onClick={() => choose(active === 3 ? -1 : active + 1)}
                  >
                    {active === 3 ? "Finish walkaround" : "Next stop"}
                    <ArrowRight size={17} />
                  </button>
                  <button
                    className="plain prev"
                    onClick={() => choose(active - 1)}
                    aria-label={
                      active === 0 ? "Return to overview" : "Previous stop"
                    }
                  >
                    <ArrowLeft size={17} />
                  </button>
                </div>
              ) : (
                <button className="primary" onClick={() => choose(0)}>
                  Start the walkaround <ArrowRight size={17} />
                </button>
              )}
            </div>
          )}
          <div className="stage">
            {mode === "flight" && (
              <div className="flight-hud">
                <span>{hud.knots} kt</span>
                <span>{hud.feet.toLocaleString()} ft</span>
                <span>HDG {String(hud.heading).padStart(3, "0")}°</span>
                {(paused || hud.ended) && (
                  <b>{hud.ended ? "Flight ended" : "Paused"}</b>
                )}
              </div>
            )}
            <div className="stage-top">
              <span className="lamp" />
              {status === "ready"
                ? "Interactive 3D"
                : status === "loading"
                  ? "Loading 3D"
                  : "Still view"}
            </div>
            <div className="model-host" ref={host}>
              {status !== "ready" && (
                <img
                  className="poster"
                  src={img(stop?.id || "overview")}
                  alt={
                    stop
                      ? stop.title
                      : "A three-quarter view of the pearl-white Airbus A350"
                  }
                />
              )}
              {stops.map((s, i) => (
                <button
                  key={s.id}
                  hidden
                  className="pin"
                  aria-label={"Inspect " + s.name}
                  tabIndex={-1}
                  ref={(el) => {
                    pins.current[i] = el;
                  }}
                  onClick={() => choose(i)}
                >
                  {num(i)}
                </button>
              ))}
            </div>
            {mode !== "flight" && (
              <div className="stage-bottom">
                <span className="gesture">
                  {status === "ready" ? (
                    <>
                      <Move size={14} /> Drag to rotate
                    </>
                  ) : status === "still" ? (
                    "Explore using the stops below"
                  ) : (
                    ""
                  )}
                </span>
                <div className="camera">
                  <button
                    aria-label="Zoom out"
                    disabled={status !== "ready"}
                    onClick={() => viewer.current?.zoom(1.18)}
                  >
                    <Minus size={16} />
                  </button>
                  <button
                    aria-label="Zoom in"
                    disabled={status !== "ready"}
                    onClick={() => viewer.current?.zoom(1 / 1.18)}
                  >
                    <Plus size={16} />
                  </button>
                  <button
                    className="overview"
                    onClick={() =>
                      mode === "parts" ? inspection(spread, "") : choose(-1)
                    }
                  >
                    <RotateCcw size={14} /> Overview
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
        <section className="catalog" id="stops" aria-labelledby="stops-title">
          <div className="section-title">
            <h2 id="stops-title">Tour stops</h2>
            <span>Choose a feature</span>
          </div>
          <div className="cards">
            {stops.map((s, i) => (
              <button
                className="card"
                aria-pressed={i === active}
                key={s.id}
                onClick={() => choose(i, true)}
              >
                <div className="thumb">
                  <img src={img(s.id)} alt="" />
                  <span className="index">{num(i)}</span>
                </div>
                <div className="card-foot">
                  <div>
                    <small>{s.category}</small>
                    <strong>{s.name}</strong>
                  </div>
                  <ArrowUpRight size={17} />
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <span>PDM Aviation</span>
        <button onClick={() => credits.current?.showModal()}>
          Sources &amp; model credits <ArrowUpRight size={13} />
        </button>
      </footer>
      <dialog
        ref={credits}
        aria-labelledby="notes-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) credits.current?.close();
        }}
      >
        <div className="notes">
          <button
            className="close"
            aria-label="Close exhibit notes"
            onClick={() => credits.current?.close()}
          >
            <X size={21} />
          </button>
          <h2 id="notes-title">Exhibit notes</h2>
          <p>
            An independent PDM exhibit about the Airbus A350 family. The
            exterior model illustrates the aircraft’s shape. The tour describes
            features shared across the family.
          </p>
          <h3>Aircraft &amp; engine</h3>
          <a href={airbus}>Airbus · A350 family ↗</a>
          <a href={stops[3].source}>Airbus · Aerospace materials ↗</a>
          <a href={engineSource}>Rolls-Royce · Trent XWB ↗</a>
          <h3>Geometry &amp; lighting</h3>
          <p>
            The interactive A350-900 has 74,462 triangles from 137 source
            objects, arranged into 12 inspection groups. Separation is
            illustrative. Free flight uses simplified speed, pitch and bank
            response.
          </p>
          <a href="https://github.com/FGMEMBERS/A350XWB/tree/04da937ab1ba0b07dabfd71d91aa33eb38316b90">
            FlightGear A350XWB · Sbyx, Jormappapa and contributors ↗
          </a>
          <a href="model/flightgear-source.zip" download>
            Download the editable aircraft and textures (GPL v2+)
          </a>
          <a href="model/FlightGear-COPYING.txt">Aircraft license</a>
          <a href="https://polyhaven.com/a/hangar_interior">
            Hangar Interior · Poly Haven (CC0) ↗
          </a>
          <p>
            A350-900 reference dimensions: 66.80 m long, with a 64.75 m
            wingspan. The engine is the Trent XWB-84.
          </p>
          <a href="https://www.airbus.com/sites/default/files/2025-11/Airbus-A350-Family-Facts-and-Figures%20November%202025.pdf">
            Airbus · Family facts and figures ↗
          </a>
          <a href="https://science.nasa.gov/mission/landsat/landsat-images/">
            Flight scenery · NASA / USGS Landsat, Molokaʻi and Lānaʻi (2023) ↗
          </a>
          <p>
            Stills use the same FlightGear geometry. Satellite imagery is shown
            on a flat surface; displayed heading, speed and altitude are
            simulated.
          </p>
        </div>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
