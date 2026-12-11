import type { Point } from "./tour";
type Assembly = { label: string; note: string; offset: Point };
// Give the assemblies a head start so small pieces separate in context.
export function homeSeparation(amount: number) {
  const spread = Math.max(0, Math.min(1, amount));
  return { spread, detail: Math.max(0, (spread - 0.15) / 0.85) };
}
export function pieceLabel(id: string) {
  const label = id
    .replace(/^fan_eng\d$/, "Fan blades")
    .replace(/^cone_eng\d$/, "Spinner")
    .replace(/^eng\.reverser$/, "Thrust reverser")
    .replace(/^lgdoor/, "Gear door")
    .replace(/^sb(?=\d)/, "Spoiler ")
    .replace(/^hstab/, "Horizontal stabilizer")
    .replace(/^wiper/, "Windshield wiper")
    .replace(/[._]/g, " ")
    .replace(/([a-z])(\d)/gi, "$1 $2");
  return label[0].toUpperCase() + label.slice(1);
}
export const assemblies: Record<string, Assembly> = {
  body: {
    label: "Fuselage",
    note: "The body stays at the centre as the other systems move apart.",
    offset: [0, 0, 0],
  },
  glass: {
    label: "Glazing & wipers",
    note: "Look for the flight deck glazing, its wipers and the twin rows of cabin windows.",
    offset: [2, 8, 0],
  },
  wingsL: {
    label: "Port wing",
    note: "Follow the swept wing panels out to the curved wingtip.",
    offset: [0, 2, -13],
  },
  wingsR: {
    label: "Starboard wing",
    note: "The opposite wing shares the same swept planform.",
    offset: [0, 2, 13],
  },
  controlsL: {
    label: "Port wing surfaces",
    note: "The slats, flaps, aileron and spoiler panels separate from the main wing.",
    offset: [-4, 9, -14],
  },
  controlsR: {
    label: "Starboard wing surfaces",
    note: "Inspect the leading-edge slats and the separate panels along the trailing edge.",
    offset: [-4, 9, 14],
  },
  enginesL: {
    label: "Port engine",
    note: "The engine group includes the outer nacelle, reverser and exhaust surfaces.",
    offset: [5, -5, -14],
  },
  enginesR: {
    label: "Starboard engine",
    note: "View the nacelle from the side to see how its surfaces meet behind the fan.",
    offset: [5, -5, 14],
  },
  fansL: {
    label: "Port fan & spinner",
    note: "The inlet fan and centre spinner move forward of their nacelle for inspection.",
    offset: [17, -4, -14],
  },
  fansR: {
    label: "Starboard fan & spinner",
    note: "Look around the spinner to see the individual curved fan blades.",
    offset: [17, -4, 14],
  },
  tail: {
    label: "Tail surfaces",
    note: "The fin, rudder, horizontal stabilizers and elevators form the tail group.",
    offset: [-12, 7, 0],
  },
  gear: {
    label: "Landing gear",
    note: "Inspect the tyres, articulated struts, scissor links and gear doors underneath the aircraft.",
    offset: [1, -13, 0],
  },
};

export function describeFragment(piece: string, id: number) {
  const title = piece.startsWith("fan_eng")
    ? "Fan blade"
    : piece === "Windshield"
      ? "Windshield pane"
      : piece === "cabin.windows"
        ? "Cabin window section"
        : "Mesh section";
  return title + " " + id;
}
