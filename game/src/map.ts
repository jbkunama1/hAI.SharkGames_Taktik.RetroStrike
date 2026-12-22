import * as THREE from 'three';
import type { AABB, FootstepSurface, MapId, Waypoint, ZoneBox } from './types';
import type { PbrTextureSet, RetroTextures } from './textures';
import { addAltstadtDetails, addDesertDetails, addHafenDetails, type SkyPalette } from './mapDetails';

function makePbrMaterial(
  set: PbrTextureSet,
  opts?: { normalScale?: number; roughness?: number; metalness?: number }
): THREE.MeshStandardMaterial {
  const ns = opts?.normalScale ?? 0.9;
  return new THREE.MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(ns, ns),
    roughnessMap: set.roughnessMap,
    roughness: opts?.roughness ?? 1.0,
    metalness: opts?.metalness ?? 0.04,
  });
}

export function normalizeFootstepSurface(raw?: string, tag?: string): FootstepSurface {
  const s = (raw ?? '').toLowerCase();
  const t = (tag ?? '').toLowerCase();
  if (
    s === 'metal' ||
    t.includes('metal') ||
    t.includes('container') ||
    t.includes('door') ||
    t.includes('grate') ||
    t.includes('ramp') ||
    t.includes('crane')
  ) {
    return 'metal';
  }
  if (
    s === 'wood' ||
    t.includes('wood') ||
    t.includes('crate') ||
    t.includes('plank') ||
    t.includes('pallet') ||
    t.includes('pier')
  ) {
    return 'wood';
  }
  return 'stone';
}

export interface MapCatalogEntry {
  id: MapId;
  code: string;
  name: string;
  subtitle: string;
}

export const MAP_CATALOG: MapCatalogEntry[] = [
  {
    id: 'rs_wueste',
    code: 'RS_WUESTE',
    name: 'Wüstenstadt',
    subtitle: 'Basar-Gassen, Katakomben & Torhaus',
  },
  {
    id: 'rs_altstadt',
    code: 'RS_ALTSTADT',
    name: 'Altstadt-Hof',
    subtitle: 'Gasthaus, Arkaden & Lagerhalle',
  },
  {
    id: 'rs_hafen',
    code: 'RS_HAFEN',
    name: 'Hafen',
    subtitle: 'Container-Labyrinth, Zollhaus & Dock',
  },
];

export interface MapInteriorLightSpec {
  pos: [number, number, number];
  color: number;
  intensity: number;
  distance: number;
}

export interface TacticalHidingSpot {
  pos: THREE.Vector3;
  watchPos: THREE.Vector3;
  wpId: string;
  crouch?: boolean;
}

export interface TacticalSmokeChoke {
  pos: THREE.Vector3;
  lane: 'a' | 'mid' | 'b';
  radius: number;
}

export interface GameMapData {
  id: MapId;
  code: string;
  name: string;
  subtitle: string;
  group: THREE.Group;
  groundSurface: FootstepSurface;
  colliders: AABB[];
  stepColliders: AABB[];
  wallMeshes: THREE.Mesh[];
  spawnsAngreifer: THREE.Vector3[];
  spawnsVerteidiger: THREE.Vector3[];
  buyZoneAngreifer: ZoneBox;
  buyZoneVerteidiger: ZoneBox;
  bombSiteA: ZoneBox;
  bombSiteB: ZoneBox;
  waypoints: Map<string, Waypoint>;
  hidingSpotsA: TacticalHidingSpot[];
  hidingSpotsB: TacticalHidingSpot[];
  smokeChokes: TacticalSmokeChoke[];
  radarWalls: Array<{ x: number; z: number; w: number; d: number; color: string }>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  skyColor: number;
  skyPalette: SkyPalette;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  interiorLights: MapInteriorLightSpec[];
  radarBgColor: string;
  getCallout: (pos: THREE.Vector3) => string;
}

export type DesertMapData = GameMapData;

function createBoxBuilder(
  group: THREE.Group,
  colliders: AABB[],
  stepColliders: AABB[],
  wallMeshes: THREE.Mesh[],
  radarWalls: Array<{ x: number; z: number; w: number; d: number; color: string }>,
  getSurfaceType: (mat: THREE.Material) => 'stone' | 'sand' | 'wood' | 'metal'
) {
  return (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    opts?: {
      collider?: boolean;
      step?: boolean;
      radarColor?: string;
      tag?: string;
      repeatScale?: number;
      surfaceType?: 'stone' | 'sand' | 'wood' | 'metal';
    }
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const scale = opts?.repeatScale ?? 3.5;
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      if (nx > 0.5) {
        uv.setXY(i, (pz + d * 0.5) / scale, (py + h * 0.5) / scale);
      } else if (ny > 0.5) {
        uv.setXY(i, (px + w * 0.5) / scale, (pz + d * 0.5) / scale);
      } else {
        uv.setXY(i, (px + w * 0.5) / scale, (py + h * 0.5) / scale);
      }
    }

    const rawSurface = opts?.surfaceType ?? getSurfaceType(mat);
    const footstepSurface = normalizeFootstepSurface(rawSurface, opts?.tag);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = h > 0.5;
    mesh.receiveShadow = true;
    mesh.userData.isWorld = true;
    mesh.userData.surfaceType = rawSurface;
    group.add(mesh);
    wallMeshes.push(mesh);

    if (opts?.collider !== false) {
      const box: AABB = {
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y,
        maxY: y + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        tag: opts?.step ? (opts?.tag ?? 'step') : opts?.tag,
        surfaceType: footstepSurface,
      };
      colliders.push(box);
      if (opts?.step) {
        stepColliders.push(box);
      }
    }
    if (opts?.radarColor) {
      radarWalls.push({ x, z, w, d, color: opts.radarColor });
    }
    return mesh;
  };
}

function addFloorDecal(
  group: THREE.Group,
  x: number,
  z: number,
  size: number,
  tex: THREE.Texture,
  y = 0.03
): void {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  group.add(mesh);
}

/**
 * Builds a symmetric waypoint graph from a compact node list.
 * Automatically symmetrizes neighbor links so bots never hit one-way dead ends.
 */
function buildWaypointGraph(
  wpList: Array<[string, number, number, Waypoint['lane'], string[], Waypoint['tag']?]>
): Map<string, Waypoint> {
  const waypoints = new Map<string, Waypoint>();
  for (const [id, x, z, lane, neighbors, tag] of wpList) {
    waypoints.set(id, { id, pos: new THREE.Vector3(x, 0, z), neighbors: [...neighbors], lane, tag });
  }
  for (const wp of waypoints.values()) {
    wp.neighbors = wp.neighbors.filter((n) => waypoints.has(n));
    for (const nId of wp.neighbors) {
      const nb = waypoints.get(nId)!;
      if (!nb.neighbors.includes(wp.id)) {
        nb.neighbors.push(wp.id);
      }
    }
  }
  return waypoints;
}

export function buildMap(id: MapId, textures: RetroTextures): GameMapData {
  if (id === 'rs_altstadt') {
    return buildAltstadtMap(textures);
  }
  if (id === 'rs_hafen') {
    return buildHafenMap(textures);
  }
  return buildDesertMap(textures);
}

// ============================================================================
// MAP 1: RS_WUESTE (Wüstenstadt — Expanded 100m x 104m Intricate Layout)
// ============================================================================
export function buildDesertMap(textures: RetroTextures): GameMapData {
  const group = new THREE.Group();
  group.name = 'Map_rs_wueste';
  const colliders: AABB[] = [];
  const stepColliders: AABB[] = [];
  const wallMeshes: THREE.Mesh[] = [];
  const radarWalls: Array<{ x: number; z: number; w: number; d: number; color: string }> = [];

  const matFloor = makePbrMaterial(textures.pbr.sandFloor, { normalScale: 0.72, metalness: 0.01 });
  const matWall = makePbrMaterial(textures.pbr.sandWall, { normalScale: 0.62, metalness: 0.01 });
  const matWallTrim = makePbrMaterial(textures.pbr.sandWallTrim, { normalScale: 0.72, metalness: 0.02 });
  const matRoofStone = makePbrMaterial(textures.pbr.desertRoofStone, { normalScale: 0.72, metalness: 0.02 });
  const matCrate = makePbrMaterial(textures.pbr.crateWood, { normalScale: 0.6, metalness: 0.03 });
  const matDoor = makePbrMaterial(textures.pbr.metalDoor, { normalScale: 0.85, metalness: 0.55 });
  const matTunnel = makePbrMaterial(textures.pbr.tunnelBrick, { normalScale: 0.9, metalness: 0.02 });

  const groundGeo = new THREE.PlaneGeometry(128, 132);
  const ground = new THREE.Mesh(groundGeo, matFloor);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.isWorld = true;
  ground.userData.surfaceType = 'sand';
  group.add(ground);
  wallMeshes.push(ground);

  const addBox = createBoxBuilder(group, colliders, stepColliders, wallMeshes, radarWalls, (mat) =>
    mat === matCrate ? 'wood' : mat === matDoor ? 'metal' : 'stone'
  );

  // EXPANDED PERIMETER WALLS (Playable bounds: X in [-50, +50], Z in [-52, +52])
  const wallH = 6.8;
  addBox(0, 0, -53, 104, wallH, 2, matWallTrim, { radarColor: '#7a684a', tag: 'perimeter' });
  addBox(0, 0, 53, 104, wallH, 2, matWallTrim, { radarColor: '#7a684a', tag: 'perimeter' });
  addBox(-51, 0, 0, 2, wallH, 108, matWallTrim, { radarColor: '#7a684a', tag: 'perimeter' });
  addBox(51, 0, 0, 2, wallH, 108, matWallTrim, { radarColor: '#7a684a', tag: 'perimeter' });

  // OUTER BUTTRESSES — carve deep recessed hiding alcoves along East/West/North/South walls
  // East wall alcoves at Z: [20..28], [-2..+6], [-28..-20]
  addBox(48.0, 0, 39.0, 4.0, 6.4, 22.0, matWallTrim, { radarColor: '#7a684a' });
  addBox(48.0, 0, 12.5, 4.0, 6.4, 13.0, matWallTrim, { radarColor: '#7a684a' });
  addBox(48.0, 0, -11.5, 4.0, 6.4, 15.0, matWallTrim, { radarColor: '#7a684a' });
  addBox(48.0, 0, -40.5, 4.0, 6.4, 21.0, matWallTrim, { radarColor: '#7a684a' });

  // West wall alcoves at Z: [15..23], [-28..-20]
  addBox(-48.0, 0, 38.0, 4.0, 6.4, 24.0, matWallTrim, { radarColor: '#7a684a' });
  addBox(-48.0, 0, 4.5, 4.0, 6.4, 19.0, matTunnel, { radarColor: '#6b5c49' });
  addBox(-48.0, 0, -12.0, 4.0, 6.4, 14.0, matWallTrim, { radarColor: '#7a684a' });
  addBox(-48.0, 0, -40.5, 4.0, 6.4, 21.0, matWallTrim, { radarColor: '#7a684a' });

  // North & South central back-wall blocks creating 4 deep corner flank pockets
  addBox(0, 0, -50.5, 38.0, 6.4, 3.0, matWallTrim, { radarColor: '#7a684a' });
  addBox(0, 0, 50.5, 38.0, 6.4, 3.0, matWallTrim, { radarColor: '#7a684a' });

  // =========================================================================
  // MAIN LANE DIVIDERS (Compartmentalized with Multiple Connector Doorways)
  // =========================================================================
  // WEST DIVIDER (X = -17): B-Katakomben / Mitte
  // Openings: T-to-B (Z: 34..50), Lower B-Conn (Z: 7..13), Upper B-Conn / Wachstube (Z: -17..-11), CT-to-B (Z: -50..-32)
  addBox(-17, 0, 23.5, 2.4, 5.8, 21.0, matWall, { radarColor: '#8d7652' });
  addBox(-17, 0, -2.0, 2.4, 5.8, 18.0, matWall, { radarColor: '#8d7652' });
  addBox(-17, 0, -24.5, 2.4, 5.8, 15.0, matWall, { radarColor: '#8d7652' });

  // EAST DIVIDER (X = +17): Mitte / A-Torhaus & A-Lang
  // Openings: T-to-A (Z: 34..50), South A-Conn (Z: 10..16), A-Kurz Katakombe (Z: -12..-5), CT-to-A (Z: -50..-32)
  addBox(17, 0, 25.0, 2.4, 5.8, 18.0, matWall, { radarColor: '#8d7652' });
  addBox(17, 0, 2.5, 2.4, 5.8, 15.0, matWall, { radarColor: '#8d7652' });
  addBox(17, 0, -22.0, 2.4, 5.8, 20.0, matWall, { radarColor: '#8d7652' });

  // =========================================================================
  // CENTER LANE: SÜD-BASAR, MITTE-DOPPELTORE & CT-SCHLEUSE
  // =========================================================================
  // Spawn protective facades (clear central exits, break direct spawn-to-spawn sightlines)
  addBox(-10.0, 0, 35.5, 8.0, 4.2, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(10.0, 0, 35.5, 8.0, 4.2, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(-10.0, 0, -35.5, 8.0, 4.2, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(10.0, 0, -35.5, 8.0, 4.2, 2.0, matWall, { radarColor: '#8d7652' });

  // Süd-Basar Interior Archway Baffle at Z = +22 (central pavilion splits Mid into West/East aisles)
  addBox(0, 0, 22.0, 7.2, 4.8, 5.4, matWallTrim, { radarColor: '#9c835c' });
  addBox(-11.5, 0, 22.0, 4.2, 4.8, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(11.5, 0, 22.0, 4.2, 4.8, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(0, 4.2, 22.0, 32.0, 0.7, 5.8, matRoofStone, { collider: false });

  // Mid South L-shaped hiding cubbies (West & East)
  addBox(-13.2, 0, 2.0, 4.6, 2.4, 1.0, matWall, { radarColor: '#8d7652' });
  addBox(-11.4, 0, 3.8, 1.0, 1.24, 2.8, matWall, { radarColor: '#9c835c' });
  addBox(13.2, 0, 5.5, 4.6, 2.4, 1.0, matWall, { radarColor: '#8d7652' });
  addBox(11.4, 0, 3.6, 1.0, 1.24, 2.8, matWall, { radarColor: '#9c835c' });

  // MITTE METAL DOUBLE DOORS at Z = -4.0 (classic 5.2m central gap with angled steel doors)
  addBox(-9.5, 0, -4.0, 13.0, 5.4, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(9.5, 0, -4.0, 13.0, 5.4, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(-2.4, 0, -3.5, 1.6, 3.8, 0.36, matDoor, { radarColor: '#56696b', repeatScale: 2.2 });
  addBox(2.4, 0, -3.5, 1.6, 3.8, 0.36, matDoor, { radarColor: '#56696b', repeatScale: 2.2 });
  addBox(0, 4.0, -4.0, 6.8, 1.4, 2.2, matRoofStone, { collider: false });

  // Walkable steel grate beneath Mitte doors
  addBox(0, 0, -4.0, 6.6, 0.04, 4.2, matDoor, {
    step: true,
    tag: 'metal_grate',
    surfaceType: 'metal',
    repeatScale: 2.0,
  });

  // CT-Mitte-Schleuse (Z = -21): Staggered L-baffle wall breaking Mid-to-CT sightline
  addBox(-2.2, 0, -21.0, 8.8, 4.4, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(11.2, 0, -21.0, 6.4, 4.4, 2.0, matWall, { radarColor: '#8d7652' });
  addBox(-10.5, 0, -14.0, 3.2, 1.25, 0.8, matDoor, { radarColor: '#56696b', repeatScale: 2.0 });
  addBox(10.5, 0, -14.0, 3.2, 1.25, 0.8, matDoor, { radarColor: '#56696b', repeatScale: 2.0 });

  // =========================================================================
  // EAST LANE: A-TORHAUS (INTERIOR ROOM), OST-GASSE, A-KURZ & BOMBENPLATZ A
  // =========================================================================
  // A-Torhaus Building (X: [22..40], Z: [14..30]) with 3 doorways:
  // South entry (X: 28..34, Z=30), North exit (X: 28..34, Z=14), West conn (Z: 18..24, X=22), East alley exit (Z: 18..24, X=40)
  addBox(25.0, 0, 30.0, 6.0, 5.2, 1.8, matWall, { radarColor: '#8d7652' });
  addBox(37.0, 0, 30.0, 6.0, 5.2, 1.8, matWall, { radarColor: '#8d7652' });
  addBox(25.0, 0, 14.0, 6.0, 5.2, 1.8, matWall, { radarColor: '#8d7652' });
  addBox(37.0, 0, 14.0, 6.0, 5.2, 1.8, matWall, { radarColor: '#8d7652' });
  addBox(22.0, 0, 27.0, 1.8, 5.2, 6.0, matWall, { radarColor: '#8d7652' });
  addBox(22.0, 0, 16.0, 1.8, 5.2, 4.0, matWall, { radarColor: '#8d7652' });
  addBox(40.0, 0, 27.0, 1.8, 5.2, 6.0, matWall, { radarColor: '#8d7652' });
  addBox(40.0, 0, 16.0, 1.8, 5.2, 4.0, matWall, { radarColor: '#8d7652' });
  // Roof over A-Torhaus
  addBox(31.0, 4.8, 22.0, 19.6, 0.7, 17.6, matRoofStone, { collider: false });
  // Interior room pillar & wooden crates inside A-Torhaus
  addBox(31.0, 0, 22.0, 2.2, 4.8, 2.2, matWallTrim, { radarColor: '#9c835c' });
  addBox(26.5, 0, 25.5, 1.6, 1.6, 1.6, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.6 });
  addBox(35.8, 0, 18.2, 1.3, 1.3, 1.3, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.3 });

  // Winding A-Lang L-Choke wall at Z = +2 (forces split between West A-Lang & East Grube alley)
  addBox(31.5, 0, 2.0, 13.0, 5.2, 2.2, matWall, { radarColor: '#8d7652' });
  addBox(38.0, 0, -4.0, 2.2, 5.2, 12.0, matWall, { radarColor: '#8d7652' }); // Creates Ost-Gasse side alley at X: 40..46!

  // A-Kurz (Mid-to-A Connector Corridor at X: [18..29], Z: [-14..-4])
  addBox(24.0, 0, -4.0, 9.0, 5.0, 1.8, matWall, { radarColor: '#8d7652' });
  addBox(22.5, 0, -14.0, 8.0, 5.0, 1.8, matWall, { radarColor: '#8d7652' });
  addBox(23.5, 4.5, -9.0, 12.0, 0.7, 11.4, matTunnel, { collider: false });

  // Bombsite A (X: [24..44], Z: [-32..-15]) — Pillars, Back-A Bunker, Ost-Nische & Crate Stacks
  addBox(33.5, 0, -24.0, 6.4, 0.05, 5.6, matCrate, {
    step: true,
    tag: 'wood_platform',
    surfaceType: 'wood',
    repeatScale: 2.0,
  });
  addBox(47.2, 0, -24.0, 3.6, 0.04, 7.2, matCrate, {
    step: true,
    tag: 'wood_platform',
    surfaceType: 'wood',
    repeatScale: 2.0,
  });

  // Back-A L-Bunker & Ost-Nische hiding lips
  addBox(38.5, 0, -35.5, 5.4, 2.4, 1.0, matWall, { radarColor: '#8d7652' });
  addBox(36.2, 0, -37.2, 1.0, 1.25, 3.2, matWall, { radarColor: '#9c835c' });
  addBox(45.8, 0, -26.2, 1.0, 1.25, 3.2, matWall, { radarColor: '#9c835c' }); // A-Ost-Nische lip
  addBox(45.8, 0, 2.5, 1.0, 1.25, 3.0, matWall, { radarColor: '#9c835c' }); // Ost-Gasse alcove lip
  addBox(27.0, 0, -27.5, 2.0, 5.0, 2.0, matWallTrim, { radarColor: '#9c835c' }); // Site A NW Pillar
  addBox(39.5, 0, -17.0, 2.0, 5.0, 2.0, matWallTrim, { radarColor: '#9c835c' }); // Site A SE Pillar
  addBox(30.5, 0, -16.5, 3.2, 1.24, 0.45, matDoor, { radarColor: '#56696b', repeatScale: 2.0 });

  // =========================================================================
  // WEST LANE: B-KATAKOMBEN (TWO-CHAMBER TUNNEL), WACHSTUBE & BOMBENPLATZ B
  // =========================================================================
  // Covered B-Katakomben complex over X: [-49..-18], Z: [-2..28]
  addBox(-33.5, 4.6, 13.0, 31.0, 0.8, 30.0, matTunnel, { collider: false });

  // Interior dividing wall splitting Katakomben into Haupttunnel (X: -32..-18) and West-Schleichgang (X: -46..-34)
  // Leaves South crossing (Z: 22..28), Mid crossing (Z: 7..13), North crossing (Z: -2..3)
  addBox(-34.0, 0, 17.5, 2.2, 4.6, 9.0, matTunnel, { radarColor: '#6b5c49' });
  addBox(-34.0, 0, 4.5, 2.2, 4.6, 5.0, matTunnel, { radarColor: '#6b5c49' });

  // Tunnel North Exit Choke at Z = -2 (L-shaped bulkhead exit into Site B)
  addBox(-42.5, 0, -2.0, 13.0, 5.2, 2.2, matTunnel, { radarColor: '#6b5c49' });
  addBox(-23.0, 0, -2.0, 10.0, 5.2, 2.2, matTunnel, { radarColor: '#6b5c49' });
  // B-Ausgang L-baffle wall inside Site B entry (forces corner clear left/right)
  addBox(-31.5, 0, -8.8, 5.4, 2.4, 1.2, matWall, { radarColor: '#8d7652' });

  // B-Wachstube (Mid-North to Site B interior connector room at X: [-28..-18], Z: [-20..-9])
  addBox(-23.0, 0, -9.0, 9.0, 5.0, 1.8, matWall, { radarColor: '#8d7652' });
  addBox(-23.0, 0, -20.0, 9.0, 5.0, 1.8, matWall, { radarColor: '#8d7652' });
  addBox(-23.0, 4.5, -14.5, 11.0, 0.7, 12.2, matTunnel, { collider: false });

  // Walkable metal grates inside B-Katakomben & West-Schleichgang
  addBox(-25.5, 0, 13.0, 5.2, 0.04, 14.0, matDoor, {
    step: true,
    tag: 'metal_grate',
    surfaceType: 'metal',
    repeatScale: 2.2,
  });
  addBox(-41.0, 0, 13.0, 4.4, 0.04, 12.0, matDoor, {
    step: true,
    tag: 'metal_grate',
    surfaceType: 'metal',
    repeatScale: 2.2,
  });

  // Bombsite B (X: [-44..-24], Z: [-32..-15]) — Raised Wood Deck, Back-B Bunker, West-Nische
  addBox(-34.0, 0, -23.5, 6.4, 0.05, 5.6, matCrate, {
    step: true,
    tag: 'wood_platform',
    surfaceType: 'wood',
    repeatScale: 2.0,
  });
  addBox(-39.0, 0, -35.5, 5.4, 2.4, 1.0, matWall, { radarColor: '#8d7652' });
  addBox(-36.5, 0, -37.2, 1.0, 1.25, 3.2, matWall, { radarColor: '#9c835c' });
  addBox(-45.8, 0, -26.0, 1.0, 1.25, 3.2, matWall, { radarColor: '#9c835c' }); // B-West-Nische lip
  addBox(-45.8, 0, 17.5, 0.8, 2.1, 3.2, matDoor, { radarColor: '#56696b', repeatScale: 2.2 }); // B-Dunkelnische bulkhead
  addBox(-29.0, 0, -28.0, 2.0, 5.0, 2.0, matWallTrim, { radarColor: '#9c835c' }); // Site B NE Pillar

  // =========================================================================
  // WOODEN CRATE CLUSTERS (Head-height, Crouch-height & Boost Stacks)
  // =========================================================================
  const addCrate = (x: number, y: number, z: number, size = 1.8) => {
    addBox(x, y, z, size, size, size, matCrate, {
      radarColor: '#a87d48',
      tag: 'crate',
      repeatScale: size,
    });
  };

  // Site A crate stacks
  addCrate(34.8, 0, -24.5, 2.0);
  addCrate(36.9, 0, -24.5, 2.0);
  addCrate(35.8, 2.0, -24.5, 1.8);
  addCrate(34.8, 0, -26.4, 1.05);
  addCrate(29.5, 0, -21.0, 1.7);
  addCrate(41.5, 0, -28.5, 1.9);
  addCrate(48.2, 0, -22.2, 1.6);

  // Site B crate stacks
  addCrate(-35.5, 0, -24.5, 2.0);
  addCrate(-33.4, 0, -24.5, 2.0);
  addCrate(-34.4, 2.0, -24.5, 1.8);
  addCrate(-35.5, 0, -26.4, 1.05);
  addCrate(-40.5, 0, -18.0, 1.8);
  addCrate(-29.5, 0, -18.5, 1.25);
  addCrate(-48.2, 0, -22.2, 1.6);

  // Mid & Corridor tactical crates
  addCrate(-6.5, 0, 11.5, 1.7);
  addCrate(6.5, 0, 12.5, 1.7);
  addCrate(0.0, 0, -13.5, 1.8);
  addCrate(-1.7, 0, -13.5, 1.18);
  addCrate(24.0, 0, 7.5, 1.7);
  addCrate(43.2, 0, -1.5, 1.5);
  addCrate(-25.0, 0, 19.0, 1.7);
  addCrate(-26.5, 0, 5.0, 1.6);
  addCrate(-42.5, 0, 7.0, 1.6);

  // Corner flank crates
  addCrate(-41.0, 0, -47.0, 1.7);
  addCrate(41.0, 0, -47.0, 1.7);
  addCrate(-41.0, 0, 47.0, 1.7);
  addCrate(41.0, 0, 47.0, 1.7);

  // Decorative desert skyline towers outside expanded perimeter
  addBox(-60, 0, -32, 12, 16, 12, matWallTrim, { collider: false });
  addBox(60, 0, -24, 12, 18, 14, matWallTrim, { collider: false });
  addBox(0, 0, -64, 20, 15, 10, matWallTrim, { collider: false });
  addBox(-58, 0, 32, 11, 14, 11, matWallTrim, { collider: false });
  addBox(60, 0, 28, 12, 15, 12, matWallTrim, { collider: false });

  // =========================================================================
  // ZONES, DECALS & SPAWNS
  // =========================================================================
  const bombSiteA: ZoneBox = {
    id: 'A',
    label: 'BOMBENPLATZ A',
    minX: 25,
    maxX: 44,
    minZ: -32,
    maxZ: -15,
    center: new THREE.Vector3(33.5, 0, -23.5),
  };
  addFloorDecal(group, 32.5, -23.0, 4.8, textures.siteADecal, 0.08);

  const bombSiteB: ZoneBox = {
    id: 'B',
    label: 'BOMBENPLATZ B',
    minX: -44,
    maxX: -25,
    minZ: -32,
    maxZ: -15,
    center: new THREE.Vector3(-34.0, 0, -23.5),
  };
  addFloorDecal(group, -33.0, -21.5, 4.8, textures.siteBDecal, 0.08);

  const buyZoneAngreifer: ZoneBox = {
    id: 'buy_ang',
    label: 'KAUFZONE (ANGREIFER)',
    minX: -16,
    maxX: 16,
    minZ: 38.5,
    maxZ: 48.5,
    center: new THREE.Vector3(0, 0, 44.0),
  };
  addFloorDecal(group, 0, 44.0, 11, textures.buyZoneDecal);

  const buyZoneVerteidiger: ZoneBox = {
    id: 'buy_ver',
    label: 'KAUFZONE (VERTEIDIGER)',
    minX: -16,
    maxX: 16,
    minZ: -48.5,
    maxZ: -38.5,
    center: new THREE.Vector3(0, 0, -44.0),
  };
  addFloorDecal(group, 0, -44.0, 11, textures.buyZoneDecal);

  const spawnsAngreifer = [
    new THREE.Vector3(0, 0, 44.0),
    new THREE.Vector3(-5.0, 0, 45.0),
    new THREE.Vector3(5.0, 0, 45.0),
    new THREE.Vector3(-10.0, 0, 43.0),
    new THREE.Vector3(10.0, 0, 43.0),
  ];

  const spawnsVerteidiger = [
    new THREE.Vector3(0, 0, -44.0),
    new THREE.Vector3(-5.0, 0, -45.0),
    new THREE.Vector3(5.0, 0, -45.0),
    new THREE.Vector3(-10.0, 0, -43.0),
    new THREE.Vector3(10.0, 0, -43.0),
  ];

  // =========================================================================
  // INTRICATE AI WAYPOINT GRAPH (42 Nodes, All Doorways & Side Alleys)
  // =========================================================================
  const waypoints = buildWaypointGraph([
    // Spawns & Mid
    ['t_spawn', 0, 43, 'spawn_ang', ['t_mid_w', 't_mid_e', 't_a_entry', 't_b_entry']],
    ['t_mid_w', -6.5, 30, 'mid', ['t_spawn', 'mid_bazar_w', 't_b_entry']],
    ['t_mid_e', 6.5, 30, 'mid', ['t_spawn', 'mid_bazar_e', 't_a_entry']],
    ['mid_bazar_w', -6.5, 19, 'mid', ['t_mid_w', 'mid_south']],
    ['mid_bazar_e', 6.5, 19, 'mid', ['t_mid_e', 'mid_south', 'conn_a_south']],
    ['mid_south', 0, 10, 'mid', ['mid_bazar_w', 'mid_bazar_e', 'mid_doors_s', 'conn_b_south', 'conn_a_south']],
    ['mid_doors_s', 0, 1, 'mid', ['mid_south', 'mid_doors'], 'choke'],
    ['mid_doors', 0, -4, 'mid', ['mid_doors_s', 'mid_north'], 'choke'],
    ['mid_north', 0, -10, 'mid', ['mid_doors', 'mid_north_w', 'mid_north_e', 'conn_a_north', 'conn_b_north']],
    ['mid_north_w', -10.5, -18, 'mid', ['mid_north', 'conn_b_north', 'ct_mid_w']],
    ['mid_north_e', 5.5, -18, 'mid', ['mid_north', 'conn_a_north', 'ct_mid_e']],
    ['ct_mid_w', -10.5, -28, 'spawn_ver', ['mid_north_w', 'ct_mid', 'ct_to_b']],
    ['ct_mid_e', 5.5, -28, 'spawn_ver', ['mid_north_e', 'ct_mid', 'ct_to_a']],
    ['ct_mid', 0, -34, 'spawn_ver', ['ct_mid_w', 'ct_mid_e', 'ct_spawn', 'ct_to_a', 'ct_to_b']],
    ['ct_spawn', 0, -43, 'spawn_ver', ['ct_mid', 'ct_to_a', 'ct_to_b']],

    // East Lane A (A-Torhaus, Ost-Gasse, A-Kurz, Site A)
    ['t_a_entry', 31, 40, 'a', ['t_spawn', 't_mid_e', 'a_house_s', 'a_alley_s']],
    ['a_house_s', 31, 30, 'a', ['t_a_entry', 'a_house_w', 'a_house_e'], 'room'],
    ['a_house_w', 26, 21, 'a', ['a_house_s', 'a_house_n', 'conn_a_south'], 'room'],
    ['a_house_e', 36, 21, 'a', ['a_house_s', 'a_house_n', 'a_alley_mid'], 'room'],
    ['a_house_n', 31, 14, 'a', ['a_house_w', 'a_house_e', 'a_long_mid'], 'room'],
    ['conn_a_south', 17, 13, 'a', ['mid_bazar_e', 'mid_south', 'a_house_w', 'a_long_mid'], 'connector'],
    ['a_alley_s', 43.5, 30, 'a', ['t_a_entry', 'a_alley_mid']],
    ['a_alley_mid', 43.5, 19, 'a', ['a_alley_s', 'a_house_e', 'a_alley_n']],
    ['a_alley_n', 43.5, 4, 'a', ['a_alley_mid', 'a_alley_exit'], 'hiding'],
    ['a_alley_exit', 42.5, -12, 'a', ['a_alley_n', 'site_a', 'a_niche_east']],
    ['a_long_mid', 21.5, 6, 'a', ['a_house_n', 'conn_a_south', 'a_long_elbow']],
    ['a_long_elbow', 21.5, -0.5, 'a', ['a_long_mid', 'a_kurz_out'], 'choke'],
    ['conn_a_north', 17, -9, 'a', ['mid_north', 'mid_north_e', 'a_kurz_mid'], 'connector'],
    ['a_kurz_mid', 24, -9, 'a', ['conn_a_north', 'a_kurz_out'], 'connector'],
    ['a_kurz_out', 32, -9, 'a', ['a_long_elbow', 'a_kurz_mid', 'site_a'], 'choke'],
    ['site_a', 32.5, -21, 'a', ['a_kurz_out', 'a_alley_exit', 'a_niche_east', 'a_bunker', 'ct_to_a'], 'site'],
    ['a_niche_east', 46.2, -24, 'a', ['site_a', 'a_alley_exit'], 'hiding'],
    ['a_bunker', 34, -33, 'a', ['site_a', 'ct_to_a'], 'hiding'],
    ['ct_to_a', 24, -39, 'a', ['ct_mid', 'ct_mid_e', 'ct_spawn', 'site_a', 'a_bunker']],

    // West Lane B (B-Katakomben, West-Schleichgang, Wachstube, Site B)
    ['t_b_entry', -31, 40, 'b', ['t_spawn', 't_mid_w', 'b_tun_main_s', 'b_tun_west_s']],
    ['b_tun_main_s', -25, 26, 'b', ['t_b_entry', 'b_tun_west_s', 'b_tun_main_m'], 'room'],
    ['b_tun_west_s', -41, 25, 'b', ['t_b_entry', 'b_tun_main_s', 'b_tun_west_m'], 'room'],
    ['b_tun_main_m', -25, 11, 'b', ['b_tun_main_s', 'conn_b_south', 'b_tun_west_m', 'b_tun_exit'], 'room'],
    ['b_tun_west_m', -41, 11, 'b', ['b_tun_west_s', 'b_tun_main_m', 'b_tun_west_n'], 'hiding'],
    ['b_tun_west_n', -41, 1, 'b', ['b_tun_west_m', 'b_tun_exit'], 'room'],
    ['conn_b_south', -17, 10, 'b', ['mid_south', 'b_tun_main_m'], 'connector'],
    ['b_tun_exit', -31.5, -2, 'b', ['b_tun_main_m', 'b_tun_west_n', 'b_entry_w', 'b_entry_e'], 'choke'],
    ['b_entry_w', -37.5, -9, 'b', ['b_tun_exit', 'site_b']],
    ['b_entry_e', -26.5, -13, 'b', ['b_tun_exit', 'conn_b_north', 'site_b']],
    ['conn_b_north', -17, -14.5, 'b', ['mid_north', 'mid_north_w', 'b_entry_e'], 'connector'],
    ['site_b', -33, -21, 'b', ['b_entry_w', 'b_entry_e', 'b_niche_west', 'b_bunker', 'ct_to_b'], 'site'],
    ['b_niche_west', -46.2, -24, 'b', ['site_b'], 'hiding'],
    ['b_bunker', -34, -33, 'b', ['site_b', 'ct_to_b'], 'hiding'],
    ['ct_to_b', -24, -39, 'b', ['ct_mid', 'ct_mid_w', 'ct_spawn', 'site_b', 'b_bunker']],
  ]);

  const hidingSpotsA: TacticalHidingSpot[] = [
    { pos: new THREE.Vector3(46.2, 0, -24.0), watchPos: new THREE.Vector3(32.5, 1.3, -22.5), wpId: 'a_niche_east', crouch: true },
    { pos: new THREE.Vector3(39.0, 0, -33.2), watchPos: new THREE.Vector3(32.5, 1.3, -22.5), wpId: 'a_bunker', crouch: true },
    { pos: new THREE.Vector3(26.5, 0, -17.5), watchPos: new THREE.Vector3(32.5, 1.3, -22.5), wpId: 'site_a', crouch: false },
    { pos: new THREE.Vector3(42.5, 0, -13.0), watchPos: new THREE.Vector3(32.5, 1.3, -22.5), wpId: 'a_alley_exit', crouch: false },
  ];

  const hidingSpotsB: TacticalHidingSpot[] = [
    { pos: new THREE.Vector3(-46.2, 0, -24.0), watchPos: new THREE.Vector3(-33.5, 1.3, -22.0), wpId: 'b_niche_west', crouch: true },
    { pos: new THREE.Vector3(-39.5, 0, -33.2), watchPos: new THREE.Vector3(-33.5, 1.3, -22.0), wpId: 'b_bunker', crouch: true },
    { pos: new THREE.Vector3(-26.5, 0, -14.5), watchPos: new THREE.Vector3(-33.5, 1.3, -22.0), wpId: 'b_entry_e', crouch: false },
    { pos: new THREE.Vector3(-40.0, 0, -15.5), watchPos: new THREE.Vector3(-33.5, 1.3, -22.0), wpId: 'b_entry_w', crouch: true },
  ];

  const smokeChokes: TacticalSmokeChoke[] = [
    { pos: new THREE.Vector3(0, 0, -4.0), lane: 'mid', radius: 6.5 },
    { pos: new THREE.Vector3(32.0, 0, -9.0), lane: 'a', radius: 6.0 },
    { pos: new THREE.Vector3(24.0, 0, -36.0), lane: 'a', radius: 6.5 },
    { pos: new THREE.Vector3(-31.5, 0, -2.0), lane: 'b', radius: 6.0 },
    { pos: new THREE.Vector3(-24.0, 0, -36.0), lane: 'b', radius: 6.5 },
  ];

  addDesertDetails(group, textures);

  return {
    id: 'rs_wueste',
    code: 'RS_WUESTE',
    name: 'Wüstenstadt',
    subtitle: 'Basar-Gassen, Katakomben & Torhaus',
    group,
    groundSurface: 'stone',
    colliders,
    stepColliders,
    wallMeshes,
    spawnsAngreifer,
    spawnsVerteidiger,
    buyZoneAngreifer,
    buyZoneVerteidiger,
    bombSiteA,
    bombSiteB,
    waypoints,
    hidingSpotsA,
    hidingSpotsB,
    smokeChokes,
    radarWalls,
    bounds: { minX: -50, maxX: 50, minZ: -52, maxZ: 52 },
    skyColor: 0x8fb8d6,
    skyPalette: {
      zenith: 0x3b78b0,
      mid: 0x8bbad8,
      horizon: 0xe6cda0,
      sunColor: 0xfff0c8,
      cloudColor: 0xfdf2dc,
      sunDir: [42, 48, 28],
      cloudAmount: 0.38,
    },
    fogColor: 0xdec49a,
    fogNear: 38,
    fogFar: 138,
    hemiSky: 0x9ecbf0,
    hemiGround: 0x826038,
    hemiIntensity: 0.94,
    sunColor: 0xffe4b0,
    sunIntensity: 3.15,
    sunPos: [48, 42, 26],
    interiorLights: [
      { pos: [-28, 3.8, 13], color: 0xffc670, intensity: 28, distance: 34 },
      { pos: [31, 3.8, 22], color: 0xffbe66, intensity: 24, distance: 28 },
    ],
    radarBgColor: '#0c140d',
    getCallout: (pos: THREE.Vector3) => {
      if (isPointInZone(pos, bombSiteA)) return 'BOMBENPLATZ A';
      if (isPointInZone(pos, bombSiteB)) return 'BOMBENPLATZ B';
      if (isPointInZone(pos, buyZoneAngreifer)) return 'ANGREIFER-SPAWN';
      if (isPointInZone(pos, buyZoneVerteidiger)) return 'VERTEIDIGER-SPAWN';
      if (pos.x > 40 && pos.z > -16 && pos.z < 28) return 'OST-GASSE';
      if (pos.x > 21 && pos.x < 41 && pos.z > 13 && pos.z < 31) return 'A-TORHAUS';
      if (pos.x > 16 && pos.x < 30 && pos.z > -15 && pos.z < -3) return 'A-KURZ';
      if (pos.x > 44.5) return pos.z < -14 ? 'A-OST-NISCHE' : 'OST-NISCHE';
      if (pos.x < -34 && pos.z > -3 && pos.z < 28) return 'WEST-SCHLEICHGANG';
      if (pos.x < -17 && pos.z > -21 && pos.z < -8) return 'B-WACHSTUBE';
      if (pos.x < -44.5) return pos.z > -3 ? 'B-DUNKELNISCHE' : 'B-WEST-NISCHE';
      if (pos.x > 17) return 'A-LANG';
      if (pos.x < -17) return 'B-KATAKOMBEN';
      if (pos.z > 15 && pos.z < 28) return 'SÜD-BASAR';
      if (pos.z < -17 && pos.z > -32) return 'CT-SCHLEUSE';
      return 'MITTE';
    },
  };
}

// ============================================================================
// MAP 2: RS_ALTSTADT (Altstadt-Hof — Expanded 100m x 104m Intricate Layout)
// ============================================================================
export function buildAltstadtMap(textures: RetroTextures): GameMapData {
  const group = new THREE.Group();
  group.name = 'Map_rs_altstadt';
  const colliders: AABB[] = [];
  const stepColliders: AABB[] = [];
  const wallMeshes: THREE.Mesh[] = [];
  const radarWalls: Array<{ x: number; z: number; w: number; d: number; color: string }> = [];

  const matCobble = makePbrMaterial(textures.pbr.cobbleFloor, { normalScale: 0.78, metalness: 0.02 });
  const matBrick = makePbrMaterial(textures.pbr.brickWall, { normalScale: 0.82, metalness: 0.02 });
  const matPlaster = makePbrMaterial(textures.pbr.stonePlaster, { normalScale: 0.55, metalness: 0.01 });
  const matPillar = makePbrMaterial(textures.pbr.pillarStone, { normalScale: 0.75, metalness: 0.02 });
  const matWarehouse = makePbrMaterial(textures.pbr.warehouseMetal, { normalScale: 0.95, metalness: 0.5 });
  const matSlate = makePbrMaterial(textures.pbr.slateRoof, { normalScale: 0.8, metalness: 0.22 });
  const matCrate = makePbrMaterial(textures.pbr.crateWood, { normalScale: 0.6, metalness: 0.03 });

  const groundGeo = new THREE.PlaneGeometry(124, 128);
  const ground = new THREE.Mesh(groundGeo, matCobble);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.isWorld = true;
  ground.userData.surfaceType = 'stone';
  group.add(ground);
  wallMeshes.push(ground);

  const addBox = createBoxBuilder(group, colliders, stepColliders, wallMeshes, radarWalls, (mat) => {
    if (mat === matCrate) return 'wood';
    if (mat === matWarehouse) return 'metal';
    return 'stone';
  });

  // EXPANDED PERIMETER WALLS (Playable space: X in [-50, +50], Z in [-52, +52])
  const wallH = 7.2;
  addBox(0, 0, -53, 104, wallH, 2, matPlaster, { radarColor: '#6f7370', tag: 'perimeter' });
  addBox(0, 0, 53, 104, wallH, 2, matPlaster, { radarColor: '#6f7370', tag: 'perimeter' });
  addBox(-51, 0, 0, 2, wallH, 108, matBrick, { radarColor: '#7a5244', tag: 'perimeter' });
  addBox(51, 0, 0, 2, wallH, 108, matPlaster, { radarColor: '#6f7370', tag: 'perimeter' });

  // Perimeter buttresses forming recessed street alcoves & corner pockets
  addBox(48.0, 0, 38.0, 4.0, 6.8, 22.0, matPlaster, { radarColor: '#6f7370' });
  addBox(48.0, 0, -39.0, 4.0, 6.8, 20.0, matPlaster, { radarColor: '#6f7370' });
  addBox(-48.0, 0, 38.0, 4.0, 6.8, 22.0, matBrick, { radarColor: '#7a5244' });
  addBox(-48.0, 0, -39.0, 4.0, 6.8, 20.0, matBrick, { radarColor: '#7a5244' });

  // =========================================================================
  // MAIN LANE DIVIDERS (X = -17 & X = +17)
  // =========================================================================
  // West Divider (B-Lagerhalle / Brunnenplatz)
  // Openings: T-to-B (Z: 34..50), Büro-Conn (Z: 6..12), Nord-Conn (Z: -17..-11), CT-to-B (Z: -50..-32)
  addBox(-17, 0, 23.0, 2.4, 5.8, 22.0, matBrick, { radarColor: '#9c5c4a' });
  addBox(-17, 0, -2.5, 2.4, 5.8, 17.0, matBrick, { radarColor: '#9c5c4a' });
  addBox(-17, 0, -24.5, 2.4, 5.8, 15.0, matBrick, { radarColor: '#9c5c4a' });

  // East Divider (Brunnenplatz / Gasthaus & A-Gasse)
  // Openings: T-to-A (Z: 34..50), Gasthaus-Conn (Z: 10..16), Gewölbegang (Z: -13..-7), CT-to-A (Z: -50..-32)
  addBox(17, 0, 25.0, 2.4, 5.8, 18.0, matBrick, { radarColor: '#9c5c4a' });
  addBox(17, 0, 1.5, 2.4, 5.8, 17.0, matBrick, { radarColor: '#9c5c4a' });
  addBox(17, 0, -22.5, 2.4, 5.8, 19.0, matBrick, { radarColor: '#9c5c4a' });

  // =========================================================================
  // CENTER LANE: SÜD-ARKADE, BRUNNENPLATZ & NORD-KIOSK
  // =========================================================================
  // Spawn protective facades
  addBox(-9.5, 0, 35.0, 7.5, 4.0, 2.0, matPlaster, { radarColor: '#9e9788' });
  addBox(9.5, 0, 35.0, 7.5, 4.0, 2.0, matPlaster, { radarColor: '#9e9788' });
  addBox(-9.5, 0, -35.0, 7.5, 4.0, 2.0, matPlaster, { radarColor: '#9e9788' });
  addBox(9.5, 0, -35.0, 7.5, 4.0, 2.0, matPlaster, { radarColor: '#9e9788' });

  // Süd-Arkade double archway (Z = +18, central pier blocks direct spawn snipe)
  addBox(0, 0, 18.0, 4.2, 5.4, 3.0, matPillar, { radarColor: '#8d918b' });
  addBox(-12.0, 0, 18.0, 7.6, 5.4, 2.2, matPillar, { radarColor: '#8d918b' });
  addBox(12.0, 0, 18.0, 7.6, 5.4, 2.2, matPillar, { radarColor: '#8d918b' });
  addBox(0, 4.0, 18.0, 24.0, 1.4, 2.6, matPillar, { collider: false });

  // Central Fountain Monument at (0, -1) + Arcade Side Pockets
  addBox(0, 0, -1.0, 5.2, 1.25, 5.2, matPillar, { radarColor: '#a2a79e', tag: 'fountain', repeatScale: 2.2 });
  addBox(0, 1.25, -1.0, 1.7, 2.6, 1.7, matPillar, { tag: 'fountain_spire', repeatScale: 1.8 });
  // L-shaped stone parapets & arcade cubbies framing Brunnenplatz
  addBox(-12.2, 0, 0.5, 3.8, 2.3, 1.0, matPillar, { radarColor: '#8d918b' });
  addBox(12.2, 0, -4.5, 3.8, 2.3, 1.0, matPillar, { radarColor: '#8d918b' });
  addBox(-8.5, 0, -9.5, 3.2, 1.25, 0.9, matPillar, { radarColor: '#9ca198', repeatScale: 2.0 });
  addBox(8.5, 0, 7.5, 3.2, 1.25, 0.9, matPillar, { radarColor: '#9ca198', repeatScale: 2.0 });

  // Nord-Arkade & Guard Kiosk at Z = -20 (splits Mid-North into West/East flanking doors)
  addBox(0, 0, -20.0, 5.2, 4.8, 4.4, matPlaster, { radarColor: '#9e9788' });
  addBox(-12.2, 0, -20.0, 7.2, 5.4, 2.2, matPillar, { radarColor: '#8d918b' });
  addBox(12.2, 0, -20.0, 7.2, 5.4, 2.2, matPillar, { radarColor: '#8d918b' });
  addBox(0, 4.0, -20.0, 24.0, 1.4, 2.6, matPillar, { collider: false });

  // =========================================================================
  // EAST LANE: GASTHAUS (INTERIOR BUILDING), OST-GASSE & STEINHOF (SITE A)
  // =========================================================================
  // Gasthaus Building (X: [22..41], Z: [10..26]) with 4 doorways & interior partition wall
  addBox(25.5, 0, 26.0, 7.0, 5.4, 1.8, matPlaster, { radarColor: '#9e9788' });
  addBox(37.5, 0, 26.0, 7.0, 5.4, 1.8, matPlaster, { radarColor: '#9e9788' });
  addBox(25.5, 0, 10.0, 7.0, 5.4, 1.8, matPlaster, { radarColor: '#9e9788' });
  addBox(37.5, 0, 10.0, 7.0, 5.4, 1.8, matPlaster, { radarColor: '#9e9788' });
  addBox(22.0, 0, 22.5, 1.8, 5.4, 7.0, matBrick, { radarColor: '#9c5c4a' });
  addBox(22.0, 0, 11.5, 1.8, 5.4, 3.0, matBrick, { radarColor: '#9c5c4a' });
  addBox(41.0, 0, 22.5, 1.8, 5.4, 7.0, matBrick, { radarColor: '#9c5c4a' });
  addBox(41.0, 0, 11.5, 1.8, 5.4, 3.0, matBrick, { radarColor: '#9c5c4a' });
  // Interior L-partition inside Gasthaus + pitched-style slate roof
  addBox(31.5, 0, 18.0, 6.4, 4.4, 1.6, matBrick, { radarColor: '#9c5c4a' });
  addBox(31.5, 5.1, 18.0, 20.6, 0.7, 17.6, matSlate, { collider: false, repeatScale: 4.0 });

  // Winding Ost-Gasse (East side alley at X: [42..49]) & A-Gasse L-choke at Z = -2
  addBox(32.0, 0, -2.0, 12.0, 5.2, 2.2, matBrick, { radarColor: '#9c5c4a' });
  addBox(39.0, 0, -8.0, 2.2, 5.2, 12.0, matPlaster, { radarColor: '#9e9788' });
  // Gewölbegang (Mid-to-A covered connector at X: [18..28], Z: [-14..-6])
  addBox(23.5, 0, -5.5, 9.0, 5.0, 1.8, matBrick, { radarColor: '#9c5c4a' });
  addBox(23.0, 0, -14.5, 8.0, 5.0, 1.8, matBrick, { radarColor: '#9c5c4a' });
  addBox(23.5, 4.6, -10.0, 11.0, 0.7, 10.6, matSlate, { collider: false });

  // Walkable wooden duckboards in A-Gasse
  addBox(31.5, 0, 18.0, 12.0, 0.04, 10.0, matCrate, {
    step: true,
    tag: 'wood_platform',
    surfaceType: 'wood',
    repeatScale: 2.2,
  });

  // Bombsite A (Steinhof): Raised Cobblestone Terrace (walkable 0.36m platform)
  addBox(34.0, 0, -24.0, 11.0, 0.36, 9.6, matPillar, {
    step: true,
    radarColor: '#6f786d',
    repeatScale: 3.0,
  });
  addBox(32.5, 0.36, -23.0, 5.2, 0.04, 4.6, matCrate, {
    step: true,
    tag: 'wood_platform',
    surfaceType: 'wood',
    repeatScale: 2.0,
  });

  // 4 Stone Courtyard Pillars + Kapellen-Nische hiding wall + crates on Site A
  addBox(29.2, 0.36, -19.8, 1.4, 4.6, 1.4, matPillar, { radarColor: '#b0b5ac', repeatScale: 2.0 });
  addBox(38.8, 0.36, -19.8, 1.4, 4.6, 1.4, matPillar, { radarColor: '#b0b5ac', repeatScale: 2.0 });
  addBox(29.2, 0.36, -28.2, 1.4, 4.6, 1.4, matPillar, { radarColor: '#b0b5ac', repeatScale: 2.0 });
  addBox(38.8, 0.36, -28.2, 1.4, 4.6, 1.4, matPillar, { radarColor: '#b0b5ac', repeatScale: 2.0 });
  addBox(35.5, 0.36, -24.5, 2.0, 2.0, 2.0, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 2.0 });
  addBox(37.6, 0.36, -24.5, 1.7, 1.7, 1.7, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.7 });
  addBox(36.4, 2.36, -24.5, 1.6, 1.6, 1.6, matCrate, { tag: 'crate', repeatScale: 1.6 });
  // Kapellen-Nische (East back-site cubby) & North L-wall
  addBox(45.5, 0, -26.5, 1.0, 1.25, 3.6, matPillar, { radarColor: '#9ca198' });
  addBox(39.0, 0, -35.5, 5.2, 2.4, 1.0, matPlaster, { radarColor: '#9e9788' });

  // =========================================================================
  // WEST LANE: B-LAGERHALLE (TWO-CHAMBER WAREHOUSE) & LAGERHOF (SITE B)
  // =========================================================================
  // Covered warehouse roof over X: [-49..-18], Z: [-1..27]
  addBox(-33.5, 5.0, 13.0, 31.0, 0.8, 28.0, matSlate, { collider: false, repeatScale: 4.0 });

  // Interior warehouse bulkhead splitting Main Hall from West Side-Corridor
  addBox(-34.5, 0, 17.0, 2.2, 5.0, 10.0, matBrick, { radarColor: '#9c5c4a' });
  addBox(-34.5, 0, 4.0, 2.2, 5.0, 5.0, matBrick, { radarColor: '#9c5c4a' });

  // Warehouse interior containers, metal floor plates & crates
  addBox(-42.5, 0, 15.5, 2.6, 2.7, 5.6, matWarehouse, { radarColor: '#567082', tag: 'container', repeatScale: 2.6 });
  addBox(-25.5, 0, 13.5, 5.6, 0.04, 14.0, matWarehouse, {
    step: true,
    tag: 'metal_ramp',
    surfaceType: 'metal',
    repeatScale: 2.4,
  });
  addBox(-23.0, 0, 18.5, 1.8, 1.8, 1.8, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.8 });
  addBox(-27.0, 0, 5.5, 1.8, 1.8, 1.8, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.8 });

  // Lager-Tor Choke at Z = -1 + L-baffle wall
  addBox(-42.5, 0, -1.0, 13.0, 5.4, 2.2, matBrick, { radarColor: '#9c5c4a' });
  addBox(-22.5, 0, -1.0, 9.0, 5.4, 2.2, matBrick, { radarColor: '#9c5c4a' });
  addBox(-31.5, 3.9, -1.0, 9.4, 1.5, 2.4, matWarehouse, { collider: false, repeatScale: 2.8 });
  addBox(-31.5, 0, -1.0, 8.4, 0.04, 3.2, matWarehouse, {
    step: true,
    tag: 'metal_ramp',
    surfaceType: 'metal',
    repeatScale: 2.2,
  });
  addBox(-31.5, 0, -8.5, 5.2, 2.4, 1.2, matPillar, { radarColor: '#8d918b' });

  // B-Nord-Flanke connector room (X: [-28..-18], Z: [-20..-9])
  addBox(-23.0, 0, -9.0, 9.0, 5.0, 1.8, matBrick, { radarColor: '#9c5c4a' });
  addBox(-23.0, 0, -20.0, 9.0, 5.0, 1.8, matBrick, { radarColor: '#9c5c4a' });
  addBox(-23.0, 4.6, -14.5, 11.0, 0.7, 12.2, matSlate, { collider: false });

  // Bombsite B (Lagerhof): Raised Steel Loading Dock (0.36m platform)
  addBox(-35.0, 0, -24.0, 11.4, 0.36, 9.6, matWarehouse, {
    step: true,
    tag: 'metal_ramp',
    surfaceType: 'metal',
    radarColor: '#5e666b',
    repeatScale: 3.0,
  });
  addBox(-38.0, 0.36, -24.0, 2.6, 2.7, 5.6, matWarehouse, { radarColor: '#567082', tag: 'container', repeatScale: 2.6 });
  addBox(-32.5, 0.36, -26.5, 1.9, 1.9, 1.9, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.9 });
  addBox(-28.0, 0, -19.5, 1.8, 1.8, 1.8, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.8 });
  addBox(-45.8, 0, -25.5, 1.0, 1.25, 3.4, matPillar, { radarColor: '#9ca198' }); // West-Laderampe cubby lip
  addBox(-38.5, 0, -35.5, 5.2, 2.4, 1.0, matBrick, { radarColor: '#9c5c4a' });

  // Extra street cover crates
  addBox(44.5, 0, 12.0, 1.6, 1.6, 1.6, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.6 });
  addBox(44.5, 0, -10.0, 1.5, 1.5, 1.5, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.5 });
  addBox(23.5, 0, 4.5, 1.8, 1.8, 1.8, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.8 });

  // Decorative skyline buildings outside expanded perimeter
  addBox(-60, 0, -30, 14, 18, 14, matBrick, { collider: false });
  addBox(60, 0, -24, 14, 20, 16, matPlaster, { collider: false });
  addBox(0, 0, -63, 22, 17, 12, matPlaster, { collider: false });
  addBox(-58, 0, 32, 14, 16, 14, matWarehouse, { collider: false });
  addBox(59, 0, 30, 14, 17, 14, matBrick, { collider: false });
  addBox(20, 0, -64, 8, 28, 8, matPillar, { collider: false }); // Clocktower

  // =========================================================================
  // BOMBSITES, BUY ZONES & SPAWNS
  // =========================================================================
  const bombSiteA: ZoneBox = {
    id: 'A',
    label: 'BOMBENPLATZ A (STEINHOF)',
    minX: 25,
    maxX: 44,
    minZ: -32,
    maxZ: -15,
    center: new THREE.Vector3(33.5, 0.4, -23.5),
  };
  addFloorDecal(group, 32.5, -23.0, 4.6, textures.siteADecal, 0.43);

  const bombSiteB: ZoneBox = {
    id: 'B',
    label: 'BOMBENPLATZ B (LAGERHOF)',
    minX: -44,
    maxX: -25,
    minZ: -32,
    maxZ: -15,
    center: new THREE.Vector3(-34.0, 0.36, -23.5),
  };
  addFloorDecal(group, -33.5, -22.5, 4.6, textures.siteBDecal, 0.39);

  const buyZoneAngreifer: ZoneBox = {
    id: 'buy_ang',
    label: 'KAUFZONE (ANGREIFER)',
    minX: -16,
    maxX: 16,
    minZ: 38.5,
    maxZ: 48.5,
    center: new THREE.Vector3(0, 0, 44.0),
  };
  addFloorDecal(group, 0, 44.0, 11, textures.buyZoneDecal);

  const buyZoneVerteidiger: ZoneBox = {
    id: 'buy_ver',
    label: 'KAUFZONE (VERTEIDIGER)',
    minX: -16,
    maxX: 16,
    minZ: -48.5,
    maxZ: -38.5,
    center: new THREE.Vector3(0, 0, -44.0),
  };
  addFloorDecal(group, 0, -44.0, 11, textures.buyZoneDecal);

  const spawnsAngreifer = [
    new THREE.Vector3(0, 0, 44.0),
    new THREE.Vector3(-5.0, 0, 45.0),
    new THREE.Vector3(5.0, 0, 45.0),
    new THREE.Vector3(-10.0, 0, 43.0),
    new THREE.Vector3(10.0, 0, 43.0),
  ];

  const spawnsVerteidiger = [
    new THREE.Vector3(0, 0, -44.0),
    new THREE.Vector3(-5.0, 0, -45.0),
    new THREE.Vector3(5.0, 0, -45.0),
    new THREE.Vector3(-10.0, 0, -43.0),
    new THREE.Vector3(10.0, 0, -43.0),
  ];

  // =========================================================================
  // INTRICATE AI WAYPOINT GRAPH (44 Nodes)
  // =========================================================================
  const waypoints = buildWaypointGraph([
    ['t_spawn', 0, 43, 'spawn_ang', ['t_mid_w', 't_mid_e', 't_a_entry', 't_b_entry']],
    ['t_mid_w', -5.5, 29, 'mid', ['t_spawn', 'mid_arch_sw', 't_b_entry']],
    ['t_mid_e', 5.5, 29, 'mid', ['t_spawn', 'mid_arch_se', 't_a_entry']],
    ['mid_arch_sw', -5.5, 18, 'mid', ['t_mid_w', 'mid_south', 'mid_west'], 'choke'],
    ['mid_arch_se', 5.5, 18, 'mid', ['t_mid_e', 'mid_south', 'mid_east', 'conn_a_south'], 'choke'],
    ['mid_south', 0, 9.5, 'mid', ['mid_arch_sw', 'mid_arch_se', 'mid_west', 'mid_east', 'conn_b_south', 'conn_a_south']],
    ['mid_west', -7.5, -1, 'mid', ['mid_arch_sw', 'mid_south', 'mid_doors', 'mid_north_w', 'conn_b_south', 'conn_b_north']],
    ['mid_east', 7.5, -1, 'mid', ['mid_arch_se', 'mid_south', 'mid_doors', 'mid_north_e', 'conn_a_south', 'conn_a_north']],
    ['mid_doors', 0, 5.0, 'mid', ['mid_south', 'mid_west', 'mid_east']],
    ['mid_north_w', -6.0, -14, 'mid', ['mid_west', 'mid_north', 'conn_b_north', 'ct_arch_w']],
    ['mid_north_e', 6.0, -14, 'mid', ['mid_east', 'mid_north', 'conn_a_north', 'ct_arch_e']],
    ['mid_north', 0, -12, 'mid', ['mid_north_w', 'mid_north_e']],
    ['ct_arch_w', -6.0, -20, 'mid', ['mid_north_w', 'ct_mid'], 'choke'],
    ['ct_arch_e', 6.0, -20, 'mid', ['mid_north_e', 'ct_mid'], 'choke'],
    ['ct_mid', 0, -31, 'spawn_ver', ['ct_arch_w', 'ct_arch_e', 'ct_spawn', 'ct_to_a', 'ct_to_b']],
    ['ct_spawn', 0, -43, 'spawn_ver', ['ct_mid', 'ct_to_a', 'ct_to_b']],

    // East Lane A (Gasthaus, Ost-Gasse, Gewölbegang, Steinhof)
    ['t_a_entry', 31.5, 40, 'a', ['t_spawn', 't_mid_e', 'a_inn_s', 'a_alley_s']],
    ['a_inn_s', 31.5, 26, 'a', ['t_a_entry', 'a_inn_w', 'a_inn_e'], 'room'],
    ['a_inn_w', 25.5, 16, 'a', ['a_inn_s', 'a_inn_n', 'conn_a_south'], 'room'],
    ['a_inn_e', 37.5, 16, 'a', ['a_inn_s', 'a_inn_n', 'a_alley_mid'], 'room'],
    ['a_inn_n', 31.5, 10, 'a', ['a_inn_w', 'a_inn_e', 'a_gasse_mid'], 'room'],
    ['conn_a_south', 17, 13, 'a', ['mid_arch_se', 'mid_south', 'mid_east', 'a_inn_w'], 'connector'],
    ['a_alley_s', 44.5, 28, 'a', ['t_a_entry', 'a_alley_mid']],
    ['a_alley_mid', 44.5, 16, 'a', ['a_alley_s', 'a_inn_e', 'a_alley_n']],
    ['a_alley_n', 44.5, -2, 'a', ['a_alley_mid', 'a_alley_exit'], 'hiding'],
    ['a_alley_exit', 43.0, -14, 'a', ['a_alley_n', 'site_a', 'a_niche_east']],
    ['a_gasse_mid', 22.0, 2, 'a', ['a_inn_n', 'a_kurz_out']],
    ['conn_a_north', 17, -10, 'a', ['mid_east', 'mid_north_e', 'a_kurz_mid'], 'connector'],
    ['a_kurz_mid', 24.5, -10, 'a', ['conn_a_north', 'a_kurz_out'], 'connector'],
    ['a_kurz_out', 32.5, -10, 'a', ['a_gasse_mid', 'a_kurz_mid', 'site_a'], 'choke'],
    ['site_a', 32.5, -22, 'a', ['a_kurz_out', 'a_alley_exit', 'a_niche_east', 'a_bunker', 'ct_to_a'], 'site'],
    ['a_niche_east', 46.2, -23.5, 'a', ['site_a', 'a_alley_exit'], 'hiding'],
    ['a_bunker', 34.0, -33, 'a', ['site_a', 'ct_to_a'], 'hiding'],
    ['ct_to_a', 24, -39, 'a', ['ct_mid', 'ct_spawn', 'site_a', 'a_bunker']],

    // West Lane B (B-Lagerhalle, West-Seitengang, Lagerhof)
    ['t_b_entry', -31.5, 40, 'b', ['t_spawn', 't_mid_w', 'b_wh_main_s', 'b_wh_west_s']],
    ['b_wh_main_s', -25.5, 25, 'b', ['t_b_entry', 'b_wh_west_s', 'b_wh_main_m'], 'room'],
    ['b_wh_west_s', -41.0, 25, 'b', ['t_b_entry', 'b_wh_main_s', 'b_wh_west_m'], 'room'],
    ['b_wh_main_m', -25.5, 10, 'b', ['b_wh_main_s', 'conn_b_south', 'b_wh_west_m', 'b_gate'], 'room'],
    ['b_wh_west_m', -40.0, 10, 'b', ['b_wh_west_s', 'b_wh_main_m', 'b_wh_west_n'], 'hiding'],
    ['b_wh_west_n', -40.0, 1, 'b', ['b_wh_west_m', 'b_gate'], 'room'],
    ['conn_b_south', -17, 9, 'b', ['mid_south', 'mid_west', 'b_wh_main_m'], 'connector'],
    ['b_gate', -31.5, -1, 'b', ['b_wh_main_m', 'b_wh_west_n', 'b_entry_w', 'b_entry_e'], 'choke'],
    ['b_entry_w', -38.0, -9, 'b', ['b_gate', 'site_b']],
    ['b_entry_e', -26.5, -13.5, 'b', ['b_gate', 'conn_b_north', 'site_b']],
    ['conn_b_north', -17, -14.5, 'b', ['mid_west', 'mid_north_w', 'b_entry_e'], 'connector'],
    ['site_b', -33.5, -22, 'b', ['b_entry_w', 'b_entry_e', 'b_niche_west', 'b_bunker', 'ct_to_b'], 'site'],
    ['b_niche_west', -46.2, -23.5, 'b', ['site_b'], 'hiding'],
    ['b_bunker', -34.0, -33, 'b', ['site_b', 'ct_to_b'], 'hiding'],
    ['ct_to_b', -24, -39, 'b', ['ct_mid', 'ct_spawn', 'site_b', 'b_bunker']],
  ]);

  const hidingSpotsA: TacticalHidingSpot[] = [
    { pos: new THREE.Vector3(46.2, 0, -23.5), watchPos: new THREE.Vector3(32.5, 1.3, -23.0), wpId: 'a_niche_east', crouch: true },
    { pos: new THREE.Vector3(38.5, 0, -33.2), watchPos: new THREE.Vector3(32.5, 1.3, -23.0), wpId: 'a_bunker', crouch: true },
    { pos: new THREE.Vector3(27.5, 0, -18.5), watchPos: new THREE.Vector3(32.5, 1.3, -23.0), wpId: 'site_a', crouch: false },
    { pos: new THREE.Vector3(43.0, 0, -14.0), watchPos: new THREE.Vector3(32.5, 1.3, -23.0), wpId: 'a_alley_exit', crouch: false },
  ];

  const hidingSpotsB: TacticalHidingSpot[] = [
    { pos: new THREE.Vector3(-46.2, 0, -23.5), watchPos: new THREE.Vector3(-33.5, 1.3, -22.5), wpId: 'b_niche_west', crouch: true },
    { pos: new THREE.Vector3(-38.5, 0, -33.2), watchPos: new THREE.Vector3(-33.5, 1.3, -22.5), wpId: 'b_bunker', crouch: true },
    { pos: new THREE.Vector3(-26.5, 0, -14.5), watchPos: new THREE.Vector3(-33.5, 1.3, -22.5), wpId: 'b_entry_e', crouch: false },
    { pos: new THREE.Vector3(-40.5, 0, -17.5), watchPos: new THREE.Vector3(-33.5, 1.3, -22.5), wpId: 'b_entry_w', crouch: true },
  ];

  const smokeChokes: TacticalSmokeChoke[] = [
    { pos: new THREE.Vector3(0, 0, -1.0), lane: 'mid', radius: 6.5 },
    { pos: new THREE.Vector3(32.5, 0, -10.0), lane: 'a', radius: 6.0 },
    { pos: new THREE.Vector3(24.0, 0, -36.0), lane: 'a', radius: 6.5 },
    { pos: new THREE.Vector3(-31.5, 0, -1.0), lane: 'b', radius: 6.0 },
    { pos: new THREE.Vector3(-24.0, 0, -36.0), lane: 'b', radius: 6.5 },
  ];

  addAltstadtDetails(group, textures);

  return {
    id: 'rs_altstadt',
    code: 'RS_ALTSTADT',
    name: 'Altstadt-Hof',
    subtitle: 'Gasthaus, Arkaden & Lagerhalle',
    group,
    groundSurface: 'stone',
    colliders,
    stepColliders,
    wallMeshes,
    spawnsAngreifer,
    spawnsVerteidiger,
    buyZoneAngreifer,
    buyZoneVerteidiger,
    bombSiteA,
    bombSiteB,
    waypoints,
    hidingSpotsA,
    hidingSpotsB,
    smokeChokes,
    radarWalls,
    bounds: { minX: -50, maxX: 50, minZ: -52, maxZ: 52 },
    skyColor: 0x769ec4,
    skyPalette: {
      zenith: 0x2c639e,
      mid: 0x75a6d0,
      horizon: 0xd9cbb8,
      sunColor: 0xffe9be,
      cloudColor: 0xf4f0e8,
      sunDir: [-36, 48, 32],
      cloudAmount: 0.52,
    },
    fogColor: 0xc2c8cc,
    fogNear: 40,
    fogFar: 142,
    hemiSky: 0xa6cff2,
    hemiGround: 0x585046,
    hemiIntensity: 0.98,
    sunColor: 0xffdca4,
    sunIntensity: 3.05,
    sunPos: [-42, 38, 30],
    interiorLights: [
      { pos: [-28, 4.0, 14], color: 0xffcf82, intensity: 28, distance: 34 },
      { pos: [31.5, 4.0, 18], color: 0xffcb78, intensity: 24, distance: 28 },
    ],
    radarBgColor: '#0c1317',
    getCallout: (pos: THREE.Vector3) => {
      if (isPointInZone(pos, bombSiteA)) return 'BOMBENPLATZ A (STEINHOF)';
      if (isPointInZone(pos, bombSiteB)) return 'BOMBENPLATZ B (LAGERHOF)';
      if (isPointInZone(pos, buyZoneAngreifer)) return 'ANGREIFER-SPAWN';
      if (isPointInZone(pos, buyZoneVerteidiger)) return 'VERTEIDIGER-SPAWN';
      if (pos.x > 41 && pos.z > -16 && pos.z < 28) return 'OST-GASSE';
      if (pos.x > 21 && pos.x < 42 && pos.z > 9 && pos.z < 27) return 'GASTHAUS';
      if (pos.x > 16 && pos.x < 30 && pos.z > -15 && pos.z < -4) return 'GEWÖLBEGANG';
      if (pos.x < -34 && pos.z > -2 && pos.z < 27) return 'WEST-SEITENGANG';
      if (pos.x < -17 && pos.z > -21 && pos.z < -8) return 'B-FLANKE';
      if (pos.x > 17) return 'A-GASSE';
      if (pos.x < -17) return pos.z > -1 ? 'B-LAGERHALLE' : 'B-HOF';
      if (pos.z > -16 && pos.z < 16) return 'BRUNNENPLATZ';
      return 'ARKADEN-MITTE';
    },
  };
}

// ============================================================================
// MAP 3: RS_HAFEN (Hafen — Expanded 100m x 104m Container Labyrinth & Dock)
// ============================================================================
export function buildHafenMap(textures: RetroTextures): GameMapData {
  const group = new THREE.Group();
  group.name = 'Map_rs_hafen';
  const colliders: AABB[] = [];
  const stepColliders: AABB[] = [];
  const wallMeshes: THREE.Mesh[] = [];
  const radarWalls: Array<{ x: number; z: number; w: number; d: number; color: string }> = [];

  const matConcrete = makePbrMaterial(textures.pbr.harborConcrete, { normalScale: 0.72, metalness: 0.03 });
  const matQuay = makePbrMaterial(textures.pbr.harborQuayWall, { normalScale: 0.8, metalness: 0.04 });
  const matContRed = makePbrMaterial(textures.pbr.containerRed, { normalScale: 0.95, metalness: 0.48 });
  const matContBlue = makePbrMaterial(textures.pbr.containerBlue, { normalScale: 0.95, metalness: 0.48 });
  const matContYellow = makePbrMaterial(textures.pbr.containerYellow, { normalScale: 0.95, metalness: 0.48 });
  const matDockWood = makePbrMaterial(textures.pbr.dockPlanks, { normalScale: 0.78, metalness: 0.02 });
  const matCrate = makePbrMaterial(textures.pbr.crateWood, { normalScale: 0.62, metalness: 0.03 });
  const matWarehouse = makePbrMaterial(textures.pbr.warehouseMetal, { normalScale: 0.92, metalness: 0.52 });
  const matDoor = makePbrMaterial(textures.pbr.metalDoor, { normalScale: 0.85, metalness: 0.55 });
  const matBrick = makePbrMaterial(textures.pbr.brickWall, { normalScale: 0.82, metalness: 0.02 });
  const matSlate = makePbrMaterial(textures.pbr.slateRoof, { normalScale: 0.8, metalness: 0.24 });
  const matCraneYellow = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.46,
    metalness: 0.55,
  });

  // Main concrete harbor quay deck (104m x 108m)
  const groundGeo = new THREE.PlaneGeometry(104, 108);
  const ground = new THREE.Mesh(groundGeo, matConcrete);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.isWorld = true;
  ground.userData.surfaceType = 'stone';
  group.add(ground);
  wallMeshes.push(ground);

  const addBox = createBoxBuilder(group, colliders, stepColliders, wallMeshes, radarWalls, (mat) => {
    if (mat === matCrate || mat === matDockWood) return 'wood';
    if (
      mat === matContRed ||
      mat === matContBlue ||
      mat === matContYellow ||
      mat === matWarehouse ||
      mat === matDoor ||
      mat === matCraneYellow
    ) {
      return 'metal';
    }
    return 'stone';
  });

  // EXPANDED PERIMETER BOUNDARIES (Playable space: X in [-50, +50], Z in [-52, +52])
  addBox(0, 0, 53.0, 104, 6.8, 2.0, matQuay, { radarColor: '#5d666e', tag: 'perimeter' });
  addBox(-51.0, 0, 0, 2.0, 6.8, 108, matBrick, { radarColor: '#7a4d40', tag: 'perimeter' });

  // North & East sea-facing concrete quay parapets (1.25m high with open harbor view)
  addBox(0, 0, -52.8, 104, 1.25, 1.4, matQuay, { radarColor: '#4e6f82', tag: 'perimeter' });
  addBox(50.8, 0, 0, 1.4, 1.25, 108, matQuay, { radarColor: '#4e6f82', tag: 'perimeter' });

  // Invisible tall containment colliders above sea parapets
  colliders.push({
    minX: -52.0,
    maxX: 52.0,
    minY: 1.25,
    maxY: 7.5,
    minZ: -53.5,
    maxZ: -52.1,
    tag: 'perimeter',
    surfaceType: 'stone',
  });
  colliders.push({
    minX: 50.1,
    maxX: 51.5,
    minY: 1.25,
    maxY: 7.5,
    minZ: -53.5,
    maxZ: 53.5,
    tag: 'perimeter',
    surfaceType: 'stone',
  });

  // =========================================================================
  // MAIN LANE DIVIDERS (X = -17 & X = +17)
  // =========================================================================
  // West Divider (Dockhalle / Kai-Promenade)
  addBox(-17, 0, 23.0, 2.4, 5.8, 22.0, matBrick, { radarColor: '#8d5244' });
  addBox(-17, 0, -2.5, 2.4, 5.8, 17.0, matWarehouse, { radarColor: '#4c6270', tag: 'metal_wall' });
  addBox(-17, 0, -24.5, 2.4, 5.8, 15.0, matQuay, { radarColor: '#69737a' });

  // East Divider (Double-stacked Shipping Containers separating Mid / Frachtterminal)
  addBox(17, 0, 25.0, 2.6, 2.7, 18.0, matContBlue, { radarColor: '#3b648a', tag: 'container', repeatScale: 2.7 });
  addBox(17, 2.7, 25.0, 2.6, 2.7, 18.0, matContRed, { tag: 'container', repeatScale: 2.7 });
  addBox(17, 0, 1.5, 2.6, 2.7, 17.0, matContYellow, { radarColor: '#b88a30', tag: 'container', repeatScale: 2.7 });
  addBox(17, 2.7, 1.5, 2.6, 2.7, 17.0, matContBlue, { tag: 'container', repeatScale: 2.7 });
  addBox(17, 0, -22.5, 2.6, 2.7, 19.0, matContRed, { radarColor: '#9c3f35', tag: 'container', repeatScale: 2.7 });
  addBox(17, 2.7, -22.5, 2.6, 2.7, 19.0, matWarehouse, { tag: 'container', repeatScale: 2.7 });

  // =========================================================================
  // CENTER LANE: SÜD-ZOLLHÄUSCHEN, ZOLLBRÜCKE & NORD-ZOLLHOF
  // =========================================================================
  // Spawn cover walls
  addBox(-9.5, 0, 35.5, 7.2, 3.6, 1.8, matQuay, { radarColor: '#758088' });
  addBox(9.5, 0, 35.5, 7.2, 3.6, 1.8, matQuay, { radarColor: '#758088' });
  addBox(-9.5, 0, -35.5, 7.2, 3.6, 1.8, matQuay, { radarColor: '#758088' });
  addBox(9.5, 0, -35.5, 7.2, 3.6, 1.8, matQuay, { radarColor: '#758088' });

  // Süd-Zollhäuschen (Interior Customs Booth at X: [-6..+6], Z: [17..26], breaks Mid sightline!)
  addBox(-4.2, 0, 26.0, 3.6, 4.4, 1.2, matQuay, { radarColor: '#707b82' });
  addBox(4.2, 0, 26.0, 3.6, 4.4, 1.2, matQuay, { radarColor: '#707b82' });
  addBox(0, 0, 17.0, 12.0, 4.4, 1.2, matQuay, { radarColor: '#707b82' });
  addBox(-6.0, 0, 24.0, 1.2, 4.4, 4.0, matWarehouse, { radarColor: '#4c6270' });
  addBox(6.0, 0, 24.0, 1.2, 4.4, 4.0, matWarehouse, { radarColor: '#4c6270' });
  addBox(0, 4.2, 21.5, 13.4, 0.6, 10.6, matSlate, { collider: false });

  // Zollbrücke Overhead Steel Customs Bridge at Z = -2.0
  addBox(-11.2, 0, -2.0, 8.8, 4.4, 2.4, matQuay, { radarColor: '#707b82' });
  addBox(11.2, 0, -2.0, 8.8, 4.4, 2.4, matQuay, { radarColor: '#707b82' });
  addBox(0, 4.3, -2.0, 32.0, 0.75, 3.0, matWarehouse, { collider: false, repeatScale: 3.0 });
  addBox(0, 0, -2.0, 13.0, 0.04, 4.2, matDoor, {
    step: true,
    tag: 'metal_grate',
    surfaceType: 'metal',
    repeatScale: 2.2,
  });

  // Staggered Mid containers & Nord-Zollhof container baffle (Z = -21)
  addBox(-6.5, 0, 7.5, 2.6, 2.7, 5.4, matContBlue, { radarColor: '#3b648a', tag: 'container', repeatScale: 2.6 });
  addBox(6.5, 0, -10.0, 2.6, 2.7, 5.4, matContYellow, { radarColor: '#b88a30', tag: 'container', repeatScale: 2.6 });
  addBox(-2.0, 0, -22.5, 9.0, 2.7, 2.6, matContRed, { radarColor: '#9c3f35', tag: 'container', repeatScale: 2.6 });
  addBox(-2.0, 2.7, -22.5, 9.0, 2.7, 2.6, matContBlue, { tag: 'container', repeatScale: 2.6 });
  addBox(9.5, 0, 12.0, 3.4, 1.24, 0.9, matQuay, { radarColor: '#869099', repeatScale: 2.0 });
  addBox(-9.5, 0, -13.5, 3.4, 1.24, 0.9, matQuay, { radarColor: '#869099', repeatScale: 2.0 });

  // Boardwalk strips along Kai-Promenade
  addBox(0, 0, 10.5, 4.6, 0.04, 7.0, matDockWood, { step: true, tag: 'pier_planks', surfaceType: 'wood', repeatScale: 2.4 });
  addBox(0, 0, -16.0, 4.6, 0.04, 6.5, matDockWood, { step: true, tag: 'pier_planks', surfaceType: 'wood', repeatScale: 2.4 });

  // =========================================================================
  // EAST LANE: CONTAINER-LABYRINTH & KRANPLATZ (BOMBENPLATZ A)
  // =========================================================================
  // Staggered double-stacked containers forming a true winding container labyrinth (X: 22..47, Z: -4..30)
  addBox(27.5, 0, 24.0, 8.0, 2.7, 2.6, matContRed, { radarColor: '#9c3f35', tag: 'container', repeatScale: 2.6 });
  addBox(27.5, 2.7, 24.0, 8.0, 2.7, 2.6, matContYellow, { tag: 'container', repeatScale: 2.6 });
  addBox(39.5, 0, 17.0, 2.6, 2.7, 10.0, matContBlue, { radarColor: '#3b648a', tag: 'container', repeatScale: 2.6 });
  addBox(39.5, 2.7, 17.0, 2.6, 2.7, 10.0, matContRed, { tag: 'container', repeatScale: 2.6 });
  addBox(29.5, 0, 11.5, 9.0, 2.7, 2.6, matContYellow, { radarColor: '#b88a30', tag: 'container', repeatScale: 2.6 });
  addBox(31.5, 0, -1.0, 11.0, 2.7, 2.6, matContBlue, { radarColor: '#3b648a', tag: 'container', repeatScale: 2.6 });
  addBox(31.5, 2.7, -1.0, 11.0, 2.7, 2.6, matContYellow, { tag: 'container', repeatScale: 2.6 });
  addBox(39.5, 0, -8.0, 2.6, 2.7, 9.0, matContRed, { radarColor: '#9c3f35', tag: 'container', repeatScale: 2.6 });

  // Zoll-Verbindung Ost (Covered metal connector at X: [18..28], Z: [-14..-6])
  addBox(23.5, 0, -5.5, 9.0, 4.8, 1.8, matWarehouse, { radarColor: '#4c6270', tag: 'metal_wall' });
  addBox(23.0, 0, -14.5, 8.0, 4.8, 1.8, matWarehouse, { radarColor: '#4c6270', tag: 'metal_wall' });
  addBox(23.5, 4.5, -10.0, 11.0, 0.65, 10.6, matWarehouse, { collider: false });

  // Bombsite A (Kranplatz): Raised steel cargo pad + Portal Gantry Crane Legs
  addBox(34.0, 0, -24.0, 11.4, 0.32, 9.4, matWarehouse, {
    step: true,
    tag: 'metal_ramp',
    surfaceType: 'metal',
    radarColor: '#56646e',
    repeatScale: 3.0,
  });
  addBox(26.5, 0, -18.5, 1.2, 8.0, 1.2, matCraneYellow, { radarColor: '#e2a628', tag: 'crane_leg' });
  addBox(41.5, 0, -18.5, 1.2, 8.0, 1.2, matCraneYellow, { radarColor: '#e2a628', tag: 'crane_leg' });
  addBox(26.5, 0, -29.5, 1.2, 8.0, 1.2, matCraneYellow, { radarColor: '#e2a628', tag: 'crane_leg' });
  addBox(41.5, 0, -29.5, 1.2, 8.0, 1.2, matCraneYellow, { radarColor: '#e2a628', tag: 'crane_leg' });

  // Bombsite A tactical cover: Red container + stacked crates + Kai-Nische hiding wall
  addBox(37.5, 0.32, -24.5, 2.6, 2.6, 5.8, matContRed, { radarColor: '#9c3f35', tag: 'container', repeatScale: 2.6 });
  addBox(31.2, 0.32, -26.5, 1.9, 1.9, 1.9, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.9 });
  addBox(33.2, 0.32, -26.5, 1.15, 1.15, 1.15, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.15 });
  addBox(29.5, 0.32, -20.5, 1.25, 1.25, 1.25, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.25 });
  addBox(46.2, 0, -25.0, 2.4, 2.6, 5.0, matContBlue, { radarColor: '#3b648a', tag: 'container', repeatScale: 2.6 }); // Kai-Nische hiding container
  addBox(36.0, 0, -36.5, 5.0, 1.26, 0.9, matQuay, { radarColor: '#869099', repeatScale: 2.0 });

  // =========================================================================
  // WEST LANE: DOCKHALLE, MASCHINENRAUM & LAGERPIER (BOMBENPLATZ B)
  // =========================================================================
  // Covered Dockhalle roof over X: [-49..-18], Z: [-1..27]
  addBox(-33.5, 5.0, 13.0, 31.0, 0.75, 28.0, matSlate, { collider: false, repeatScale: 4.0 });

  // Interior Maschinenraum dividing wall creating Werkstatt-Gang (X: -46..-35) & Main Hall
  addBox(-34.5, 0, 17.5, 2.2, 5.0, 10.0, matBrick, { radarColor: '#8d5244' });
  addBox(-34.5, 0, 4.0, 2.2, 5.0, 5.0, matWarehouse, { radarColor: '#4c6270' });

  // Dockhalle interior containers & metal deck
  addBox(-42.5, 0, 15.0, 2.6, 2.6, 5.8, matContBlue, { radarColor: '#3b648a', tag: 'container', repeatScale: 2.6 });
  addBox(-25.5, 0, 13.0, 5.6, 0.04, 14.0, matWarehouse, {
    step: true,
    tag: 'metal_ramp',
    surfaceType: 'metal',
    repeatScale: 2.4,
  });
  addBox(-23.0, 0, 19.0, 1.8, 1.8, 1.8, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.8 });
  addBox(-27.0, 0, 5.0, 1.8, 1.8, 1.8, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.8 });

  // Dockhalle North Gate Choke at Z = -1 + L-baffle bulkhead
  addBox(-42.5, 0, -1.0, 13.0, 5.4, 2.2, matBrick, { radarColor: '#8d5244' });
  addBox(-22.5, 0, -1.0, 9.0, 5.4, 2.2, matBrick, { radarColor: '#8d5244' });
  addBox(-31.5, 3.9, -1.0, 9.4, 1.5, 2.4, matWarehouse, { collider: false, repeatScale: 2.8 });
  addBox(-31.5, 0, -1.0, 8.4, 0.04, 3.2, matDoor, {
    step: true,
    tag: 'metal_grate',
    surfaceType: 'metal',
    repeatScale: 2.2,
  });
  addBox(-31.5, 0, -8.5, 5.2, 2.4, 1.2, matQuay, { radarColor: '#707b82' });

  // Zoll-Gang West (Mid-North to Site B connector room at X: [-28..-18], Z: [-20..-9])
  addBox(-23.0, 0, -9.0, 9.0, 4.8, 1.8, matWarehouse, { radarColor: '#4c6270' });
  addBox(-23.0, 0, -20.0, 9.0, 4.8, 1.8, matWarehouse, { radarColor: '#4c6270' });
  addBox(-23.0, 4.5, -14.5, 11.0, 0.65, 12.2, matWarehouse, { collider: false });

  // Bombsite B (Lagerpier): Raised Wooden Pier Deck + Containers & Hiding Cubbies
  addBox(-35.0, 0, -24.0, 11.6, 0.32, 9.6, matDockWood, {
    step: true,
    tag: 'pier_planks',
    surfaceType: 'wood',
    radarColor: '#7a654a',
    repeatScale: 2.8,
  });
  addBox(-38.5, 0.32, -24.0, 2.6, 2.6, 5.8, matContYellow, { radarColor: '#b88a30', tag: 'container', repeatScale: 2.6 });
  addBox(-31.5, 0.32, -26.5, 1.9, 1.9, 1.9, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.9 });
  addBox(-31.5, 2.22, -26.5, 1.55, 1.55, 1.55, matCrate, { tag: 'crate', repeatScale: 1.55 });
  addBox(-29.7, 0.32, -26.5, 1.08, 1.08, 1.08, matCrate, { radarColor: '#a87d48', tag: 'crate', repeatScale: 1.08 });
  addBox(-46.0, 0, -26.0, 1.0, 1.25, 3.4, matQuay, { radarColor: '#869099' }); // West-Pier-Nische lip
  addBox(-38.5, 0, -35.5, 5.0, 2.4, 1.0, matQuay, { radarColor: '#707b82' });

  // Outer port warehouse silhouettes outside South & West perimeter
  addBox(-62, 0, 14, 16, 15, 34, matBrick, { collider: false });
  addBox(-60, 0, -32, 14, 13, 20, matWarehouse, { collider: false });
  addBox(-20, 0, 64, 26, 15, 12, matWarehouse, { collider: false });
  addBox(20, 0, 64, 24, 13, 12, matBrick, { collider: false });

  // =========================================================================
  // BOMBSITES, BUY ZONES & SPAWNS
  // =========================================================================
  const bombSiteA: ZoneBox = {
    id: 'A',
    label: 'BOMBENPLATZ A (KRANPLATZ)',
    minX: 25,
    maxX: 44,
    minZ: -32,
    maxZ: -15,
    center: new THREE.Vector3(33.5, 0.32, -23.5),
  };
  addFloorDecal(group, 33.0, -23.0, 4.8, textures.siteADecal, 0.36);

  const bombSiteB: ZoneBox = {
    id: 'B',
    label: 'BOMBENPLATZ B (LAGERPIER)',
    minX: -44,
    maxX: -25,
    minZ: -32,
    maxZ: -15,
    center: new THREE.Vector3(-34.0, 0.32, -23.5),
  };
  addFloorDecal(group, -33.5, -22.5, 4.8, textures.siteBDecal, 0.36);

  const buyZoneAngreifer: ZoneBox = {
    id: 'buy_ang',
    label: 'KAUFZONE (ANGREIFER)',
    minX: -16,
    maxX: 16,
    minZ: 38.5,
    maxZ: 48.5,
    center: new THREE.Vector3(0, 0, 44.0),
  };
  addFloorDecal(group, 0, 44.0, 11, textures.buyZoneDecal);

  const buyZoneVerteidiger: ZoneBox = {
    id: 'buy_ver',
    label: 'KAUFZONE (VERTEIDIGER)',
    minX: -16,
    maxX: 16,
    minZ: -48.5,
    maxZ: -38.5,
    center: new THREE.Vector3(0, 0, -44.0),
  };
  addFloorDecal(group, 0, -44.0, 11, textures.buyZoneDecal);

  const spawnsAngreifer = [
    new THREE.Vector3(0, 0, 44.0),
    new THREE.Vector3(-5.0, 0, 45.0),
    new THREE.Vector3(5.0, 0, 45.0),
    new THREE.Vector3(-10.0, 0, 43.0),
    new THREE.Vector3(10.0, 0, 43.0),
  ];

  const spawnsVerteidiger = [
    new THREE.Vector3(0, 0, -44.0),
    new THREE.Vector3(-5.0, 0, -45.0),
    new THREE.Vector3(5.0, 0, -45.0),
    new THREE.Vector3(-10.0, 0, -43.0),
    new THREE.Vector3(10.0, 0, -43.0),
  ];

  // =========================================================================
  // INTRICATE AI WAYPOINT GRAPH (44 Nodes)
  // =========================================================================
  const waypoints = buildWaypointGraph([
    ['t_spawn', 0, 43, 'spawn_ang', ['t_mid_w', 't_mid_e', 't_a_entry', 't_b_entry']],
    ['t_mid_w', -10.0, 29, 'mid', ['t_spawn', 'mid_booth_w', 't_b_entry']],
    ['t_mid_e', 10.0, 29, 'mid', ['t_spawn', 'mid_booth_e', 't_a_entry']],
    ['mid_booth_w', -10.5, 19, 'mid', ['t_mid_w', 'mid_south']],
    ['mid_booth_e', 10.5, 19, 'mid', ['t_mid_e', 'mid_south', 'conn_a_south']],
    ['mid_south', 0, 11, 'mid', ['mid_booth_w', 'mid_booth_e', 'mid_doors', 'conn_b_south', 'conn_a_south']],
    ['mid_doors', 0, -2, 'mid', ['mid_south', 'mid_north', 'conn_b_south', 'conn_a_south'], 'choke'],
    ['mid_north', 0, -12, 'mid', ['mid_doors', 'mid_north_w', 'mid_north_e', 'conn_a_north', 'conn_b_north']],
    ['mid_north_w', -10.5, -18, 'mid', ['mid_north', 'conn_b_north', 'ct_mid_w']],
    ['mid_north_e', 8.5, -18, 'mid', ['mid_north', 'conn_a_north', 'ct_mid_e']],
    ['ct_mid_w', -10.5, -29, 'spawn_ver', ['mid_north_w', 'ct_mid', 'ct_to_b']],
    ['ct_mid_e', 8.5, -29, 'spawn_ver', ['mid_north_e', 'ct_mid', 'ct_to_a']],
    ['ct_mid', 0, -34, 'spawn_ver', ['ct_mid_w', 'ct_mid_e', 'ct_spawn', 'ct_to_a', 'ct_to_b']],
    ['ct_spawn', 0, -43, 'spawn_ver', ['ct_mid', 'ct_to_a', 'ct_to_b']],

    // East Lane A (Container-Labyrinth, Zoll-Verbindung, Kranplatz)
    ['t_a_entry', 31.5, 40, 'a', ['t_spawn', 't_mid_e', 'a_lab_sw', 'a_lab_se']],
    ['a_lab_sw', 21.5, 29, 'a', ['t_a_entry', 'a_lab_w']],
    ['a_lab_se', 44.5, 29, 'a', ['t_a_entry', 'a_lab_e']],
    ['a_lab_w', 21.5, 17, 'a', ['a_lab_sw', 'conn_a_south', 'a_lab_mid', 'a_lab_nw']],
    ['a_lab_mid', 32.0, 17.5, 'a', ['a_lab_w', 'a_lab_nw'], 'room'],
    ['a_lab_e', 45.0, 14, 'a', ['a_lab_se', 'a_alley_n']],
    ['a_lab_nw', 22.0, 5, 'a', ['a_lab_w', 'a_lab_mid', 'a_kurz_out']],
    ['conn_a_south', 17, 13, 'a', ['mid_booth_e', 'mid_south', 'mid_doors', 'a_lab_w'], 'connector'],
    ['a_alley_n', 45.0, -3, 'a', ['a_lab_e', 'a_alley_exit'], 'hiding'],
    ['a_alley_exit', 44.5, -14, 'a', ['a_alley_n', 'site_a', 'a_niche_east']],
    ['conn_a_north', 17, -10, 'a', ['mid_north', 'mid_north_e', 'a_kurz_mid'], 'connector'],
    ['a_kurz_mid', 24.5, -10, 'a', ['conn_a_north', 'a_kurz_out'], 'connector'],
    ['a_kurz_out', 32.5, -10, 'a', ['a_lab_nw', 'a_kurz_mid', 'site_a'], 'choke'],
    ['site_a', 32.5, -22.5, 'a', ['a_kurz_out', 'a_alley_exit', 'a_niche_east', 'a_bunker', 'ct_to_a'], 'site'],
    ['a_niche_east', 43.0, -29.0, 'a', ['site_a', 'a_alley_exit', 'a_bunker'], 'hiding'],
    ['a_bunker', 34.0, -34.0, 'a', ['site_a', 'a_niche_east', 'ct_to_a'], 'hiding'],
    ['ct_to_a', 24.0, -39.0, 'a', ['ct_mid', 'ct_mid_e', 'ct_spawn', 'site_a', 'a_bunker']],

    // West Lane B (Dockhalle, Werkstatt-Gang, Zoll-Gang West, Lagerpier)
    ['t_b_entry', -31.5, 40, 'b', ['t_spawn', 't_mid_w', 'b_dock_main_s', 'b_dock_west_s']],
    ['b_dock_main_s', -25.5, 25, 'b', ['t_b_entry', 'b_dock_west_s', 'b_dock_main_m'], 'room'],
    ['b_dock_west_s', -41.0, 25, 'b', ['t_b_entry', 'b_dock_main_s', 'b_dock_west_m'], 'room'],
    ['b_dock_main_m', -25.5, 10, 'b', ['b_dock_main_s', 'conn_b_south', 'b_dock_west_m', 'b_gate'], 'room'],
    ['b_dock_west_m', -39.5, 10, 'b', ['b_dock_west_s', 'b_dock_main_m', 'b_dock_west_n'], 'hiding'],
    ['b_dock_west_n', -39.5, 1, 'b', ['b_dock_west_m', 'b_gate'], 'room'],
    ['conn_b_south', -17, 9, 'b', ['mid_south', 'mid_doors', 'b_dock_main_m'], 'connector'],
    ['b_gate', -31.5, -1, 'b', ['b_dock_main_m', 'b_dock_west_n', 'b_entry_w', 'b_entry_e'], 'choke'],
    ['b_entry_w', -38.0, -9, 'b', ['b_gate', 'site_b']],
    ['b_entry_e', -26.5, -13.5, 'b', ['b_gate', 'conn_b_north', 'site_b']],
    ['conn_b_north', -17, -14.5, 'b', ['mid_north', 'mid_north_w', 'b_entry_e'], 'connector'],
    ['site_b', -33.5, -22, 'b', ['b_entry_w', 'b_entry_e', 'b_niche_west', 'b_bunker', 'ct_to_b'], 'site'],
    ['b_niche_west', -46.2, -23.5, 'b', ['site_b'], 'hiding'],
    ['b_bunker', -34.0, -33, 'b', ['site_b', 'ct_to_b'], 'hiding'],
    ['ct_to_b', -24, -39, 'b', ['ct_mid', 'ct_mid_w', 'ct_spawn', 'site_b', 'b_bunker']],
  ]);

  const hidingSpotsA: TacticalHidingSpot[] = [
    { pos: new THREE.Vector3(43.2, 0, -29.0), watchPos: new THREE.Vector3(33.0, 1.3, -23.0), wpId: 'a_niche_east', crouch: true },
    { pos: new THREE.Vector3(36.0, 0, -34.5), watchPos: new THREE.Vector3(33.0, 1.3, -23.0), wpId: 'a_bunker', crouch: true },
    { pos: new THREE.Vector3(28.0, 0, -19.5), watchPos: new THREE.Vector3(33.0, 1.3, -23.0), wpId: 'site_a', crouch: false },
    { pos: new THREE.Vector3(44.5, 0, -14.5), watchPos: new THREE.Vector3(33.0, 1.3, -23.0), wpId: 'a_alley_exit', crouch: false },
  ];

  const hidingSpotsB: TacticalHidingSpot[] = [
    { pos: new THREE.Vector3(-46.2, 0, -23.5), watchPos: new THREE.Vector3(-33.5, 1.3, -22.5), wpId: 'b_niche_west', crouch: true },
    { pos: new THREE.Vector3(-38.5, 0, -33.2), watchPos: new THREE.Vector3(-33.5, 1.3, -22.5), wpId: 'b_bunker', crouch: true },
    { pos: new THREE.Vector3(-26.5, 0, -14.5), watchPos: new THREE.Vector3(-33.5, 1.3, -22.5), wpId: 'b_entry_e', crouch: false },
    { pos: new THREE.Vector3(-41.0, 0, -17.5), watchPos: new THREE.Vector3(-33.5, 1.3, -22.5), wpId: 'b_entry_w', crouch: true },
  ];

  const smokeChokes: TacticalSmokeChoke[] = [
    { pos: new THREE.Vector3(0, 0, -2.0), lane: 'mid', radius: 6.5 },
    { pos: new THREE.Vector3(32.5, 0, -10.0), lane: 'a', radius: 6.0 },
    { pos: new THREE.Vector3(24.0, 0, -36.0), lane: 'a', radius: 6.5 },
    { pos: new THREE.Vector3(-31.5, 0, -1.0), lane: 'b', radius: 6.0 },
    { pos: new THREE.Vector3(-24.0, 0, -36.0), lane: 'b', radius: 6.5 },
  ];

  addHafenDetails(group, textures);

  return {
    id: 'rs_hafen',
    code: 'RS_HAFEN',
    name: 'Hafen',
    subtitle: 'Container-Labyrinth, Zollhaus & Dock',
    group,
    groundSurface: 'stone',
    colliders,
    stepColliders,
    wallMeshes,
    spawnsAngreifer,
    spawnsVerteidiger,
    buyZoneAngreifer,
    buyZoneVerteidiger,
    bombSiteA,
    bombSiteB,
    waypoints,
    hidingSpotsA,
    hidingSpotsB,
    smokeChokes,
    radarWalls,
    bounds: { minX: -50, maxX: 50, minZ: -52, maxZ: 52 },
    skyColor: 0x7ca6c4,
    skyPalette: {
      zenith: 0x265985,
      mid: 0x76a8cc,
      horizon: 0xd2dfe6,
      sunColor: 0xffecc4,
      cloudColor: 0xf0f4f7,
      sunDir: [46, 44, -26],
      cloudAmount: 0.56,
    },
    fogColor: 0xb2c5d2,
    fogNear: 38,
    fogFar: 145,
    hemiSky: 0xaad2ef,
    hemiGround: 0x424e58,
    hemiIntensity: 1.02,
    sunColor: 0xffe6ba,
    sunIntensity: 3.05,
    sunPos: [48, 36, -28],
    interiorLights: [
      { pos: [-28, 4.0, 14], color: 0xffd284, intensity: 28, distance: 34 },
      { pos: [0, 3.6, 21.5], color: 0xffcc78, intensity: 20, distance: 22 },
    ],
    radarBgColor: '#0a151c',
    getCallout: (pos: THREE.Vector3) => {
      if (isPointInZone(pos, bombSiteA)) return 'BOMBENPLATZ A (KRANPLATZ)';
      if (isPointInZone(pos, bombSiteB)) return 'BOMBENPLATZ B (LAGERPIER)';
      if (isPointInZone(pos, buyZoneAngreifer)) return 'ANGREIFER-SPAWN';
      if (isPointInZone(pos, buyZoneVerteidiger)) return 'VERTEIDIGER-SPAWN';
      if (pos.x > -7 && pos.x < 7 && pos.z > 16 && pos.z < 27) return 'ZOLLHÄUSCHEN';
      if (pos.x > 16 && pos.x < 30 && pos.z > -15 && pos.z < -4) return 'ZOLL-VERBINDUNG OST';
      if (pos.x < -17 && pos.z > -21 && pos.z < -8) return 'ZOLL-GANG WEST';
      if (pos.x < -34 && pos.z > -2 && pos.z < 27) return 'WERKSTATT-GANG';
      if (pos.x > 17) return 'CONTAINER-LABYRINTH';
      if (pos.x < -17) return pos.z > -1 ? 'DOCKHALLE' : 'LAGERPIER';
      if (pos.z > -6 && pos.z < 2) return 'ZOLLBRÜCKE';
      return 'KAI-PROMENADE';
    },
  };
}

export function getGroundHeightAt(
  pos: THREE.Vector3,
  colliders: AABB[],
  radius = 0.35,
  maxStepY?: number
): number {
  let y = 0;
  for (const b of colliders) {
    if (maxStepY !== undefined && b.maxY > maxStepY) continue;
    if (
      pos.x + radius > b.minX &&
      pos.x - radius < b.maxX &&
      pos.z + radius > b.minZ &&
      pos.z - radius < b.maxZ
    ) {
      if (b.maxY > y) y = b.maxY;
    }
  }
  return y;
}

export function detectSurfaceAt(
  pos: THREE.Vector3,
  map: GameMapData,
  radius = 0.35
): FootstepSurface {
  let bestY = -Infinity;
  let bestSurface: FootstepSurface | null = null;

  for (const b of map.colliders) {
    if (
      pos.x + radius > b.minX &&
      pos.x - radius < b.maxX &&
      pos.z + radius > b.minZ &&
      pos.z - radius < b.maxZ
    ) {
      if (b.maxY <= pos.y + 0.42 && b.maxY >= pos.y - 0.35 && b.maxY > bestY) {
        bestY = b.maxY;
        bestSurface = b.surfaceType ?? normalizeFootstepSurface(undefined, b.tag);
      }
    }
  }

  return bestSurface ?? map.groundSurface;
}

export function isPointInZone(pos: THREE.Vector3, zone: ZoneBox): boolean {
  return (
    pos.x >= zone.minX &&
    pos.x <= zone.maxX &&
    pos.z >= zone.minZ &&
    pos.z <= zone.maxZ
  );
}

/**
 * Fast 2D horizontal segment vs AABB clearance check used by A* start-node selection
 * so bots inside rooms or behind walls never try to walk through a wall toward a closer node.
 */
function hasWalkableClearance2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  colliders: AABB[],
  pad = 0.28
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;
  const dirX = dx / dist;
  const dirZ = dz / dist;

  for (const b of colliders) {
    if (b.maxY < 0.45 || b.minY > 1.7) continue;
    const minX = b.minX - pad;
    const maxX = b.maxX + pad;
    const minZ = b.minZ - pad;
    const maxZ = b.maxZ + pad;

    let tmin = 0;
    let tmax = dist;

    if (Math.abs(dirX) < 1e-6) {
      if (ax < minX || ax > maxX) continue;
    } else {
      let tx1 = (minX - ax) / dirX;
      let tx2 = (maxX - ax) / dirX;
      if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
      tmin = Math.max(tmin, tx1);
      tmax = Math.min(tmax, tx2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dirZ) < 1e-6) {
      if (az < minZ || az > maxZ) continue;
    } else {
      let tz1 = (minZ - az) / dirZ;
      let tz2 = (maxZ - az) / dirZ;
      if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
      tmin = Math.max(tmin, tz1);
      tmax = Math.min(tmax, tz2);
      if (tmin > tmax) continue;
    }

    if (tmin < dist && tmax > 0) return false;
  }
  return true;
}

/**
 * Finds the nearest walkable waypoint to a world position, preferring nodes with
 * unobstructed 2D line-of-sight when colliders are provided.
 */
export function findNearestWaypointId(
  waypoints: Map<string, Waypoint>,
  fromPos: THREE.Vector3,
  colliders?: AABB[]
): string {
  let bestLosId: string | null = null;
  let bestLosDist = Infinity;
  let bestAnyId = 'mid_south';
  let bestAnyDist = Infinity;

  for (const wp of waypoints.values()) {
    const dSq = wp.pos.distanceToSquared(fromPos);
    if (dSq < bestAnyDist) {
      bestAnyDist = dSq;
      bestAnyId = wp.id;
    }
    if (colliders && dSq < bestLosDist) {
      if (hasWalkableClearance2D(fromPos.x, fromPos.z, wp.pos.x, wp.pos.z, colliders, 0.22)) {
        bestLosDist = dSq;
        bestLosId = wp.id;
      }
    }
  }
  return bestLosId ?? bestAnyId;
}

/**
 * A* shortest-path search weighted by Euclidean distance, with optional LOS-aware
 * start-node selection and optional lane bias / avoid-node penalty for flanking!
 */
export function findShortestPath(
  waypoints: Map<string, Waypoint>,
  fromPos: THREE.Vector3,
  targetId: string,
  colliders?: AABB[],
  avoidIds?: Set<string>
): string[] {
  const targetWp = waypoints.get(targetId);
  if (!targetWp) return [targetId];

  const startId = findNearestWaypointId(waypoints, fromPos, colliders);
  if (startId === targetId) return [targetId];

  const open: string[] = [startId];
  const inOpen = new Set<string>([startId]);
  const closed = new Set<string>();
  const cameFrom = new Map<string, string | null>([[startId, null]]);
  const gScore = new Map<string, number>([[startId, 0]]);
  const fScore = new Map<string, number>([
    [startId, waypoints.get(startId)!.pos.distanceTo(targetWp.pos)],
  ]);

  while (open.length > 0) {
    // Pick open node with lowest fScore
    let bestIdx = 0;
    let bestF = fScore.get(open[0]) ?? Infinity;
    for (let i = 1; i < open.length; i++) {
      const f = fScore.get(open[i]) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }
    const cur = open.splice(bestIdx, 1)[0];
    inOpen.delete(cur);

    if (cur === targetId) break;
    closed.add(cur);

    const node = waypoints.get(cur);
    if (!node) continue;
    const curG = gScore.get(cur) ?? Infinity;

    for (const nxtId of node.neighbors) {
      if (closed.has(nxtId)) continue;
      const nxt = waypoints.get(nxtId);
      if (!nxt) continue;
      const edgeCost = node.pos.distanceTo(nxt.pos) + (avoidIds?.has(nxtId) ? 28 : 0);
      const tentativeG = curG + edgeCost;
      if (tentativeG < (gScore.get(nxtId) ?? Infinity)) {
        cameFrom.set(nxtId, cur);
        gScore.set(nxtId, tentativeG);
        fScore.set(nxtId, tentativeG + nxt.pos.distanceTo(targetWp.pos));
        if (!inOpen.has(nxtId)) {
          open.push(nxtId);
          inOpen.add(nxtId);
        }
      }
    }
  }

  if (!cameFrom.has(targetId)) return [targetId];
  const path: string[] = [];
  let step: string | null = targetId;
  while (step !== null) {
    path.push(step);
    step = cameFrom.get(step) ?? null;
  }
  path.reverse();
  return path;
}
