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
import { stops, num, airbus, modelSource, engineSource } from "./tour";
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
  const stop = stops[active];
  useEffect(() => {
    let mounted = true;
    function still() {
      if (mounted) {
        viewer.current?.dispose();
        viewer.current = null;
        setStatus("still");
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
        <section
          className="hangar"
          ref={section}
          tabIndex={-1}
          aria-label="Aircraft walkaround"
        >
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
                : "Explore the Airbus A350 in 3D, from its distinctive flight deck windows to the curve of its wingtips."}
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
          <div className="stage">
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
                <button className="overview" onClick={() => choose(-1)}>
                  <RotateCcw size={14} /> Overview
                </button>
              </div>
            </div>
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
          <h3>Model &amp; imagery</h3>
          <p>
            “A350” from Aircraft Models by amvlab. The original logo-free
            geometry and texture are bundled with the exhibit. The stills are
            original renderings of that model.
          </p>
          <a href={modelSource}>Model source · amvlab ↗</a>
          <a href="https://creativecommons.org/licenses/by/4.0/">
            Creative Commons Attribution 4.0 ↗
          </a>
        </div>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
