import { Matrix4, Quaternion, Vector3, type Object3D } from "three";

export type V3 = [number, number, number];

export interface Frame {
  origin: V3;
  up: V3;
  forward: V3;
  scale?: number;
}

export interface Pending {
  pending: string;
}

export interface Unframed {
  unframed: string;
}

export type Slot = Frame | Pending | Unframed;

export const ROUTES = {
  home: "/",
  backstage: "/",
  moon: "/moon",
  vault: "/vault",
  arcade: "/arcade",
  galaxy: "/galaxy",
  station: "/station",
  lab: "/lab",
  projects: "/projects",
  inside: "/inside",
  desk: "/desk",
  lost: "/lost",
  notFound: "*",
  lighthouse: "/lighthouse",
  ringline: "/ringline",
  "drive-in": "/drive-in",
  trophies: "/trophies",
  neighbor: "/neighbor",
  hush: "/hush",
} as const;

export type Place = keyof typeof ROUTES;

export interface Edge {
  from: Place;
  to: Place;
  both: boolean;
  frames: Partial<Record<Place, Slot>>;
}

const Y: V3 = [0, 1, 0];

const edges = {
  "home-moon": {
    from: "home",
    to: "moon",
    both: false,
    frames: {
      home: { unframed: "2D page: the moon disc in features/space" },
      moon: { unframed: "scripted: the swoop from space always plays, ending at the saved spot or the landing spot" },
    },
  },
  "home-ring": {
    from: "home",
    to: "projects",
    both: false,
    frames: {
      home: { unframed: "2D page: the ring planet in features/space" },
      projects: { unframed: "scripted: the projects arrival as today" },
    },
  },
  "home-hall": {
    from: "home",
    to: "trophies",
    both: false,
    frames: {
      home: { unframed: "2D page: the ring planet in features/space, once a trophy is won" },
      trophies: { unframed: "scripted: the trophy room spawn" },
    },
  },
  "home-berry": {
    from: "home",
    to: "arcade",
    both: false,
    frames: {
      home: { unframed: "2D page: the berry planet in features/space" },
      arcade: { unframed: "scripted: the landing approach onto the berry planet, ending at the foot of the stairs (arcade room/scene.ts)" },
    },
  },
  "stage-door": {
    from: "backstage",
    to: "moon",
    both: true,
    frames: {
      backstage: { unframed: "2D page: the STAGE DOOR in features/backstage" },
      moon: { unframed: "scripted: the brick door on the catwalk behind the bio card (moon/scene/loft.ts), placed by the card layout" },
    },
  },
  shaft: {
    from: "moon",
    to: "vault",
    both: true,
    frames: {
      moon: {
        origin: [18.679079015, 15.382108181, -25.709546647],
        up: [0.529065765, 0.435682446, -0.728196554],
        forward: [0.809016994, 0, 0.587785252],
      },
      vault: { origin: [0, 27, 0], up: Y, forward: [0, 0, -1] },
    },
  },
  "moon-pad": {
    from: "moon",
    to: "galaxy",
    both: true,
    frames: {
      moon: {
        origin: [-7.286952128, 35.301718856, -3.244360116],
        up: [-0.201343357, 0.975410085, -0.089643838],
        forward: [0.891081453, 0.220397743, 0.396735024],
      },
      galaxy: {
        origin: [0, -122.650350921, 106.296970799],
        up: [0, 0.755689083, -0.654930538],
        forward: [-0.999550703, 0.01963036, 0.022650415],
      },
    },
  },
  freight: {
    from: "vault",
    to: "arcade",
    both: true,
    frames: {
      vault: { origin: [3.925, 0, -9.80170058], up: Y, forward: [0.5, 0, 0.866025404] },
      arcade: { origin: [-4.918790709805658, 0, 3.7743208598540683], up: Y, forward: [0.7933533402912352, 0, -0.6087614290087207] },
    },
  },
  pod: {
    from: "station",
    to: "moon",
    both: false,
    frames: {
      station: { origin: [-7.3, 0, -33], up: Y, forward: [1, 0, 0] },
      moon: {
        origin: [44.263211168, 162.046529134, 76.666130649],
        up: [0.239712769, 0.877582562, 0.415194696],
        forward: [0.866025404, 0, -0.5],
        scale: 0.1,
      },
    },
  },
  "station-dock": {
    from: "galaxy",
    to: "station",
    both: false,
    frames: {
      galaxy: {
        origin: [-109.773609836, -77.18228704, 0.546096163],
        up: [-0.579932638, 0.409020043, -0.70454293],
        forward: [0.602053974, 0.797797263, -0.032412046],
        scale: 0.1,
      },
      station: { origin: [0, 0, 5], up: Y, forward: [0, 0, -1] },
    },
  },
  "station-undock": {
    from: "station",
    to: "galaxy",
    both: false,
    frames: {
      station: { origin: [0, 0, 5], up: Y, forward: [0, 0, 1] },
      galaxy: {
        origin: [-109.773609836, -77.18228704, 0.546096163],
        up: [-0.579932638, 0.409020043, -0.70454293],
        forward: [-0.602053974, -0.797797263, 0.032412046],
        scale: 0.1,
      },
    },
  },
  lab: {
    from: "station",
    to: "lab",
    both: true,
    frames: {
      station: { origin: [5.939696962, 0, -14.060303038], up: Y, forward: [0.707106781, 0, 0.707106781] },
      lab: { origin: [3.6, 0, 8], up: Y, forward: [0, 0, -1] },
    },
  },
  "berry-launch": {
    from: "arcade",
    to: "galaxy",
    both: false,
    frames: {
      arcade: { origin: [-4.066871197633017, 0, -1.3966240230867377], up: Y, forward: [-0.945783999449539, 0, -0.32479628443877623] },
      galaxy: { origin: [-140.100505063, 0, -140.100505063], up: [0.707106781, 0, 0.707106781], forward: Y },
    },
  },
  "berry-land": {
    from: "galaxy",
    to: "arcade",
    both: false,
    frames: {
      galaxy: { origin: [-140.100505063, 0, -140.100505063], up: [0.707106781, 0, 0.707106781], forward: Y },
      arcade: {
        origin: [12.027236638815127, -8.353652815771909, 9.228823263772206],
        up: [0.2405447327763025, 0.9529269436845617, 0.1845764652754441],
        forward: [-0.7560077738256649, 0.3032, -0.5801051679783266],
      },
    },
  },
  ring: {
    from: "galaxy",
    to: "projects",
    both: false,
    frames: {
      galaxy: {
        origin: [138.882214689, 37.03525725, -138.882214689],
        up: [-0.694861582, -0.185296422, 0.694861582],
        forward: [-0.131024356, 0.982682673, 0.131024356],
      },
      projects: { origin: [56.32538993475021, 0, -82.62838766851462], up: Y, forward: [-0.5632538993475021, 0, 0.8262838766851462] },
    },
  },
  hall: {
    from: "galaxy",
    to: "trophies",
    both: false,
    frames: {
      galaxy: {
        origin: [138.882214689, 37.03525725, -138.882214689],
        up: [-0.694861582, -0.185296422, 0.694861582],
        forward: [-0.131024356, 0.982682673, 0.131024356],
      },
      trophies: { origin: [0, 7.2, 0], up: Y, forward: [0, 0, -1] },
    },
  },
  "hall-door": {
    from: "trophies",
    to: "galaxy",
    both: false,
    frames: {
      trophies: { origin: [0, 0, 8.4], up: Y, forward: [0, 0, 1] },
      galaxy: {
        origin: [138.882214689, 37.03525725, -138.882214689],
        up: [-0.694861582, -0.185296422, 0.694861582],
        forward: [-0.131024356, 0.982682673, 0.131024356],
      },
    },
  },
  "hall-well": {
    from: "trophies",
    to: "projects",
    both: false,
    frames: {
      trophies: { origin: [0, -1.6, -3.6], up: Y, forward: [0, 0, -1] },
      projects: { origin: [56.32538993475021, 0, -82.62838766851462], up: Y, forward: [-0.5632538993475021, 0, 0.8262838766851462] },
    },
  },
  card: {
    from: "galaxy",
    to: "home",
    both: false,
    frames: {
      galaxy: {
        origin: [84.894624946, 148.833954551, 206.753959262],
        up: [-0.397333225, 0.332555559, -0.855297088],
        forward: [0.265295703, 0.933856108, 0.239856123],
      },
      home: { unframed: "2D page: the card settles into place" },
    },
  },
  jug: {
    from: "station",
    to: "inside",
    both: true,
    frames: {
      station: { origin: [2.75, 0.508, -24.45], up: Y, forward: [0, 0, -1] },
      inside: { origin: [0, 0, 31.9], up: [0, 0, 1], forward: [0, 1, 0] },
    },
  },
  "mouse-hole": {
    from: "backstage",
    to: "desk",
    both: true,
    frames: {
      backstage: { unframed: "2D page: the mouse hole at the foot of the STAGE DOOR wall in features/backstage" },
      desk: { origin: [18, 0, 23], up: Y, forward: [0, 0, -1] },
    },
  },
  "claim-tag": {
    from: "notFound",
    to: "lost",
    both: true,
    frames: {
      notFound: { unframed: "2D page: the claim tag on the lost path in pages/NotFound" },
      lost: { origin: [9.5, 6.5, 7.5], up: Y, forward: [0, 0, -1] },
    },
  },
  beacon: {
    from: "moon",
    to: "lighthouse",
    both: true,
    frames: {
      moon: {
        origin: [8.131173361925015, -24.21984447807915, 45.17318534402786],
        up: [0.15579307112260632, -0.47603438398574155, 0.8655170617922573],
        forward: [0.08433091842423435, 0.8794266684967632, 0.4685051023568576],
      },
      lighthouse: { origin: [0.8, -7.065, 17.6], up: Y, forward: [0, 0, -1] },
    },
  },
  headlamp: {
    from: "station",
    to: "ringline",
    both: true,
    frames: {
      station: { origin: [2.6, 0, -34.3], up: Y, forward: [-0.3303504247281061, 0, -0.9438583563660174] },
      ringline: {
        origin: [2.4837456666072324, 0, 33.061842544897736],
        up: [0.9703214767358602, 0, 0.2418185927201205],
        forward: [0.2418185927201205, 0, -0.9703214767358602],
      },
    },
  },
  "last-stop": {
    from: "ringline",
    to: "lighthouse",
    both: true,
    frames: {
      ringline: { origin: [-15.359609690826527, 0, 21.39637563106116], up: [0.5, 0, 0.8660254037844386], forward: [-0.8660254037844386, 0, 0.5] },
      lighthouse: { origin: [-1.55, -0.13, 28.6], up: Y, forward: [0, 0, -1] },
    },
  },
  comet: {
    from: "lighthouse",
    to: "drive-in",
    both: true,
    frames: {
      lighthouse: { origin: [-28.129327050136162, 0.7538614692938608, -28.129327050136173], up: Y, forward: [-0.7071067811865475, 0, -0.7071067811865477] },
      "drive-in": { origin: [53.176514923962856, 4.181138530706139, 16.40787659122249], up: Y, forward: [-0.9848077530122079, 0, -0.1736481776669304] },
    },
  },
  "neighbor-door": {
    from: "moon",
    to: "neighbor",
    both: true,
    frames: {
      moon: {
        origin: [-30.282422959, 13.028446575, 17.483565047],
        up: [0.231660781, 0.963558185, -0.133749414],
        forward: [-0.834465867, 0.267498829, 0.481779093],
      },
      neighbor: { origin: [0, 1.025, 7], up: [0, 0, 1], forward: Y },
    },
  },
  "neighbor-move": {
    from: "neighbor",
    to: "hush",
    both: true,
    frames: {
      neighbor: { origin: [0, 1.025, -7], up: [0, 0, -1], forward: Y },
      hush: { origin: [0, 1.025, 14], up: [0, 0, -1], forward: Y },
    },
  },
} satisfies Record<string, Edge>;

export type EdgeId = keyof typeof edges;

export const EDGES: Record<EdgeId, Edge> = edges;

export const isFrame = (s: Slot | undefined): s is Frame => !!s && "origin" in s;

export function frameOf(edge: EdgeId, place: Place): Frame {
  const slot = EDGES[edge].frames[place];
  if (!isFrame(slot)) throw new Error(`portal ${edge} has no frame on the ${place} side${slot ? `: ${"pending" in slot ? slot.pending : slot.unframed}` : ""}`);
  return slot;
}

export interface Pose {
  position: V3;
  look: V3;
  velocity: V3;
}

export interface Relative {
  offset: V3;
  yaw: number;
  pitch: number;
  velocity: V3;
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function basis(frame: Frame) {
  const up = unit(frame.up);
  const f = frame.forward;
  const forward = unit([f[0] - up[0] * dot(f, up), f[1] - up[1] * dot(f, up), f[2] - up[2] * dot(f, up)]);
  return { right: cross(forward, up), up, forward };
}

const sized = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];

const local = (frame: Frame, v: V3): V3 => {
  const { right, up, forward } = basis(frame);
  return [dot(v, right), dot(v, up), -dot(v, forward)];
};

const world = (frame: Frame, v: V3): V3 => {
  const { right, up, forward } = basis(frame);
  return [0, 1, 2].map((i) => right[i] * v[0] + up[i] * v[1] - forward[i] * v[2]) as V3;
};

export function headingAngle(up: V3, forward: V3, dir: V3) {
  const { right, forward: f } = basis({ origin: [0, 0, 0], up, forward });
  return Math.atan2(-dot(dir, right), dot(dir, f));
}

export function relative(frame: Frame, pose: Pose): Relative {
  const d: V3 = [pose.position[0] - frame.origin[0], pose.position[1] - frame.origin[1], pose.position[2] - frame.origin[2]];
  const look = unit(pose.look);
  return {
    offset: sized(local(frame, d), 1 / (frame.scale ?? 1)),
    yaw: headingAngle(frame.up, frame.forward, look),
    pitch: Math.asin(Math.max(-1, Math.min(1, dot(look, unit(frame.up))))),
    velocity: sized(local(frame, pose.velocity), 1 / (frame.scale ?? 1)),
  };
}

export function absolute(frame: Frame, rel: Relative): Pose {
  const k = frame.scale ?? 1;
  const p = world(frame, sized(rel.offset, k));
  const c = Math.cos(rel.pitch);
  return {
    position: [frame.origin[0] + p[0], frame.origin[1] + p[1], frame.origin[2] + p[2]],
    look: world(frame, [-c * Math.sin(rel.yaw), Math.sin(rel.pitch), -c * Math.cos(rel.yaw)]),
    velocity: world(frame, sized(rel.velocity, k)),
  };
}

export function across(edge: EdgeId, from: Place, pose: Pose): Pose {
  const e = EDGES[edge];
  const to = e.from === from ? e.to : e.from;
  return absolute(frameOf(edge, to), relative(frameOf(edge, from), pose));
}

export function placeOn(object: Object3D, frame: Frame) {
  const { right, up, forward } = basis(frame);
  const m = new Matrix4().makeBasis(new Vector3(...right), new Vector3(...up), new Vector3(-forward[0], -forward[1], -forward[2]));
  object.position.set(...frame.origin);
  object.quaternion.copy(new Quaternion().setFromRotationMatrix(m));
  object.scale.setScalar(frame.scale ?? 1);
  return object;
}
