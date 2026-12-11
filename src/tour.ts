export type Point = [number, number, number];
type Stop = {
  id: string;
  name: string;
  title: string;
  category: string;
  body: string;
  anchor: Point;
  target: Point;
  eye: Point;
  source: string;
};
export const airbus =
  "https://www.airbus.com/en/products-services/commercial-aircraft/passenger-aircraft/a350-family";
export const engineSource =
  "https://www.rolls-royce.com/media/press-releases/2018/04-02-2018-rr-trent-xwb-97-prepares-for-entry-into-service.aspx";
export const modelSource =
  "https://github.com/amvlab/aircraft-models/tree/91d835e8e851b2317fe79af291c9fed6153fd525";
export const stops: Stop[] = [
  {
    id: "flight-deck",
    name: "Flight deck",
    title: "The flight deck windows",
    category: "Nose & glazing",
    anchor: [30, 2.1, -1.7],
    target: [27, 1, 0],
    eye: [48, 7, -25],
    body: "Look just above the nose. The dark surround connects the flight deck windows into a single sweep, giving the A350 its recognizable mask. Rotate toward the side to see how the glass follows the curve of the fuselage.",
    source: airbus,
  },
  {
    id: "wingtip",
    name: "Wingtip",
    title: "The curved wingtip",
    category: "Wing & aerodynamics",
    anchor: [-14.1, 5, -33.7],
    target: [-8, 2, -23],
    eye: [12, 11, -52],
    body: "Trace the wing outwards. It sweeps back, narrows, then curves upward at the tip. This shape helps reduce the drag associated with producing lift, especially valuable on a long flight.",
    source: airbus,
  },
  {
    id: "engine",
    name: "Trent XWB",
    title: "The Trent XWB engine",
    category: "Propulsion",
    anchor: [11.4, -1.5, -12.1],
    target: [8, -1.2, -10.7],
    eye: [29, 1.6, -21],
    body: "Look into the circular intake beneath the wing. Each Rolls-Royce Trent XWB has a front fan nearly three metres across. Most of the air it moves passes around the engine core to produce thrust.",
    source: engineSource,
  },
  {
    id: "fuselage",
    name: "Fuselage",
    title: "The composite fuselage",
    category: "Airframe & materials",
    anchor: [-10, 2, -2.9],
    target: [-6, 1, 0],
    eye: [-3, 13, -45],
    body: "Follow the row of cabin windows along the body. Under the paint, carbon-fibre reinforced plastic forms much of the fuselage structure. The fibres give it strength while keeping the airframe light.",
    source:
      "https://www.airbus.com/en/newsroom/news/2016-10-advancing-aerospace-materials",
  },
];
export const num = (i: number) => String(i + 1).padStart(2, "0");
