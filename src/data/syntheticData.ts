import type {
  EmergencyContact,
  HazardReport,
  RoadEdge,
  RoadGraph,
  RoadNode,
  SafeZone,
  Shelter,
} from '../types';

/**
 * Coordinates centered on Hubballi, Karnataka, India (15.3647° N, 75.1240° E).
 * SIMULATED DEMONSTRATION DATA — synthetic relief centres, hazards, and road graph
 * aligned with Hubballi arterial corridors for hackathon demonstration.
 */
export const MAP_DEFAULT_CENTER: [number, number] = [15.361, 75.1245];
export const MAP_DEFAULT_ZOOM = 13;

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const RAW_NODES: RoadNode[] = [
  { id: 'n1', name: 'Unkal Lake West (Lowland)', lat: 15.3765, lng: 75.1055, elevationMeters: 622, kind: 'intersection', isSimulated: true },
  { id: 'n2', name: 'Unkal Cross (PB Road)', lat: 15.3755, lng: 75.1155, elevationMeters: 628, kind: 'intersection', isSimulated: true },
  { id: 'n3', name: 'Unkal Hilltop / Amargol South', lat: 15.382, lng: 75.1185, elevationMeters: 648, kind: 'safe_zone_access', isSimulated: true },
  { id: 'n4', name: 'Gokul Road (New Bus Stand)', lat: 15.3565, lng: 75.0955, elevationMeters: 632, kind: 'intersection', isSimulated: true },
  { id: 'n5', name: 'Tolankere Lake Bund (Gokul Rd)', lat: 15.3585, lng: 75.1055, elevationMeters: 623, kind: 'intersection', isSimulated: true },
  { id: 'n6', name: 'KLE Technological University Gate', lat: 15.3693, lng: 75.122, elevationMeters: 640, kind: 'shelter_access', isSimulated: true },
  { id: 'n7', name: 'Akshay Park Cross (Lowland)', lat: 15.3502, lng: 75.1095, elevationMeters: 621, kind: 'intersection', isSimulated: true },
  { id: 'n8', name: 'Vidyanagar (Shirur Park Cross)', lat: 15.3635, lng: 75.127, elevationMeters: 638, kind: 'intersection', isSimulated: true },
  { id: 'n9', name: 'Nrupatunga Betta Foothills', lat: 15.3765, lng: 75.129, elevationMeters: 658, kind: 'safe_zone_access', isSimulated: true },
  { id: 'n10', name: 'Old Hubballi Nala Crossing', lat: 15.3395, lng: 75.1285, elevationMeters: 618, kind: 'shelter_access', isSimulated: true },
  { id: 'n11', name: 'Hosur Cross (PB Road)', lat: 15.3538, lng: 75.1294, elevationMeters: 633, kind: 'shelter_access', isSimulated: true },
  { id: 'n12', name: 'Keshwapur West (Kusugal Rd)', lat: 15.362, lng: 75.1435, elevationMeters: 646, kind: 'intersection', isSimulated: true },
  { id: 'n13', name: 'Hubballi Railway Junction (UBL)', lat: 15.343, lng: 75.138, elevationMeters: 626, kind: 'intersection', isSimulated: true },
  { id: 'n14', name: 'CBT (Central Bus Terminal)', lat: 15.3444, lng: 75.1453, elevationMeters: 630, kind: 'shelter_access', isSimulated: true },
  { id: 'n15', name: 'Keshwapur East Ridge', lat: 15.3611, lng: 75.1495, elevationMeters: 650, kind: 'safe_zone_access', isSimulated: true },
  { id: 'n16', name: 'Tarihal Road — Manjunath Nagar', lat: 15.3445, lng: 75.102, elevationMeters: 620, kind: 'intersection', isSimulated: true },
  { id: 'n17', name: 'Deshpande Nagar (Club Road)', lat: 15.357, lng: 75.1378, elevationMeters: 639, kind: 'shelter_access', isSimulated: true },
  { id: 'n18', name: 'Rani Channamma Circle', lat: 15.3502, lng: 75.1376, elevationMeters: 631, kind: 'intersection', isSimulated: true },
];

const NODE_LOOKUP = Object.fromEntries(RAW_NODES.map((n) => [n.id, n]));

function makeEdge(
  id: string,
  name: string,
  from: string,
  to: string,
  isLowLying: boolean,
): RoadEdge {
  const a = NODE_LOOKUP[from];
  const b = NODE_LOOKUP[to];
  const dist = haversineMeters(a.lat, a.lng, b.lat, b.lng);
  return {
    id,
    name,
    from,
    to,
    distanceMeters: dist,
    baseWeight: dist,
    isLowLying,
    isSimulated: true,
  };
}

function edgeMidpoint(fromId: string, toId: string): { lat: number; lng: number } {
  const a = NODE_LOOKUP[fromId];
  const b = NODE_LOOKUP[toId];
  return {
    lat: Number(((a.lat + b.lat) / 2).toFixed(5)),
    lng: Number(((a.lng + b.lng) / 2).toFixed(5)),
  };
}

const RAW_EDGES: RoadEdge[] = [
  makeEdge('e1', 'Unkal Lake Bund Road', 'n1', 'n2', true),
  makeEdge('e2', 'Unkal–Gokul Bypass Link', 'n1', 'n4', true),
  makeEdge('e3', 'PB Road North (Unkal–KLE)', 'n2', 'n6', false),
  makeEdge('e4', 'Unkal–Tolankere Feeder Rd', 'n2', 'n5', true),
  makeEdge('e5', 'Unkal–Amargol Ridge Rd', 'n2', 'n3', false),
  makeEdge('e6', 'KLE–Vidyanagar Shirur Rd', 'n6', 'n8', false),
  makeEdge('e7', 'Unkal Hilltop–Nrupatunga Link', 'n3', 'n9', false),
  makeEdge('e8', 'Gokul Road Main (Bus Stand–Tolankere)', 'n4', 'n5', true),
  makeEdge('e9', 'Gokul–Akshay Park Rd', 'n4', 'n7', true),
  makeEdge('e10', 'Tolankere–Vidyanagar Link', 'n5', 'n8', true),
  makeEdge('e11', 'Tolankere–KLE Campus Rd', 'n5', 'n6', false),
  makeEdge('e12', 'KLE–Nrupatunga Foothills Rd', 'n6', 'n9', false),
  makeEdge('e13', 'Akshay Park–Manjunath Nagar Rd', 'n7', 'n16', true),
  makeEdge('e14', 'Gokul–Tarihal Road Link', 'n4', 'n16', true),
  makeEdge('e15', 'Akshay Park–Hosur Connector', 'n7', 'n11', true),
  makeEdge('e16', 'Tarihal Rd–Old Hubballi Bypass', 'n16', 'n10', true),
  makeEdge('e17', 'PB Road Central (Vidyanagar–Hosur)', 'n8', 'n11', false),
  makeEdge('e18', 'Vidyanagar–Deshpande Nagar Rd', 'n8', 'n17', false),
  makeEdge('e19', 'Nrupatunga–Keshwapur West Rd', 'n9', 'n12', false),
  makeEdge('e20', 'Vidyanagar–Nrupatunga Rd', 'n8', 'n9', false),
  makeEdge('e21', 'Hosur–Deshpande Nagar Rd', 'n11', 'n17', false),
  makeEdge('e22', 'Deshpande Nagar–Keshwapur Rd', 'n17', 'n12', false),
  makeEdge('e23', 'PB Road (Hosur–Channamma Circle)', 'n11', 'n18', false),
  makeEdge('e24', 'Old Hubballi–Railway Station Rd', 'n10', 'n13', true),
  makeEdge('e25', 'Channamma Circle–Deshpande Nagar', 'n18', 'n17', false),
  makeEdge('e26', 'Station Road (Channamma–UBL)', 'n18', 'n13', false),
  makeEdge('e27', 'Channamma Circle–CBT Main Rd', 'n18', 'n14', false),
  makeEdge('e28', 'Railway Station–CBT Link', 'n13', 'n14', false),
  makeEdge('e29', 'CBT–Keshwapur East Rd', 'n14', 'n15', false),
  makeEdge('e30', 'Keshwapur West–East Ridge', 'n12', 'n15', false),
];

export const SYNTHETIC_ROAD_GRAPH: RoadGraph = {
  nodes: RAW_NODES,
  edges: RAW_EDGES,
};

export const SYNTHETIC_SHELTERS: Shelter[] = [
  {
    id: 'sh-1',
    name: 'KLE Tech Relief Centre (SIMULATED)',
    nodeId: 'n6',
    lat: NODE_LOOKUP['n6'].lat,
    lng: NODE_LOOKUP['n6'].lng,
    address: 'KLE Technological University Campus, Vidyanagar, Hubballi (Simulated)',
    status: 'open',
    totalBeds: 140,
    occupiedBeds: 92,
    foodSupplyUnits: 420,
    foodStatus: 'adequate',
    medicalKits: 65,
    medicalStatus: 'adequate',
    contactPhone: 'Simulated: +91-836-000-0101',
    managerNotes: 'Elevated campus hall, drinking water and backup power active.',
    updatedAt: '2026-12-12T10:30:00Z',
    isSimulated: true,
  },
  {
    id: 'sh-2',
    name: 'Hosur Community Relief Hall (SIMULATED)',
    nodeId: 'n11',
    lat: NODE_LOOKUP['n11'].lat,
    lng: NODE_LOOKUP['n11'].lng,
    address: 'Hosur Cross, PB Road, Hubballi (Simulated)',
    status: 'open',
    totalBeds: 90,
    occupiedBeds: 74,
    foodSupplyUnits: 140,
    foodStatus: 'low',
    medicalKits: 22,
    medicalStatus: 'low',
    contactPhone: 'Simulated: +91-836-000-0102',
    managerNotes: 'Receiving families from Gokul Road; medical resupply requested.',
    updatedAt: '2026-12-12T10:45:00Z',
    isSimulated: true,
  },
  {
    id: 'sh-3',
    name: 'Deshpande Nagar Relief Hub (SIMULATED)',
    nodeId: 'n17',
    lat: NODE_LOOKUP['n17'].lat,
    lng: NODE_LOOKUP['n17'].lng,
    address: 'Club Road, Deshpande Nagar, Hubballi (Simulated)',
    status: 'open',
    totalBeds: 180,
    occupiedBeds: 55,
    foodSupplyUnits: 610,
    foodStatus: 'adequate',
    medicalKits: 95,
    medicalStatus: 'adequate',
    contactPhone: 'Simulated: +91-836-000-0103',
    managerNotes: 'High capacity available; first-aid triage team on duty.',
    updatedAt: '2026-12-12T11:00:00Z',
    isSimulated: true,
  },
  {
    id: 'sh-4',
    name: 'CBT Municipal Relief Hall (SIMULATED)',
    nodeId: 'n14',
    lat: NODE_LOOKUP['n14'].lat,
    lng: NODE_LOOKUP['n14'].lng,
    address: 'Near Central Bus Terminal (CBT), Hubballi (Simulated)',
    status: 'full',
    totalBeds: 85,
    occupiedBeds: 85,
    foodSupplyUnits: 190,
    foodStatus: 'adequate',
    medicalKits: 30,
    medicalStatus: 'adequate',
    contactPhone: 'Simulated: +91-836-000-0104',
    managerNotes: 'All beds occupied. Directing arrivals to Deshpande Nagar Hub.',
    updatedAt: '2026-12-12T11:10:00Z',
    isSimulated: true,
  },
  {
    id: 'sh-5',
    name: 'Old Hubballi Relief Annex (SIMULATED)',
    nodeId: 'n10',
    lat: NODE_LOOKUP['n10'].lat,
    lng: NODE_LOOKUP['n10'].lng,
    address: 'Old Hubballi Nala Crossing, Hubballi (Simulated)',
    status: 'closed',
    totalBeds: 60,
    occupiedBeds: 0,
    foodSupplyUnits: 45,
    foodStatus: 'critical',
    medicalKits: 8,
    medicalStatus: 'critical',
    contactPhone: 'Simulated: +91-836-000-0105',
    managerNotes: 'Temporarily closed due to low-lying drain water seepage.',
    updatedAt: '2026-12-12T09:50:00Z',
    isSimulated: true,
  },
];

export const SYNTHETIC_SAFE_ZONES: SafeZone[] = [
  {
    id: 'sz-1',
    name: 'Unkal Hilltop Safe Zone (SIMULATED)',
    nodeId: 'n3',
    lat: NODE_LOOKUP['n3'].lat,
    lng: NODE_LOOKUP['n3'].lng,
    radiusMeters: 260,
    elevationMeters: 648,
    capacityPeople: 600,
    description: 'Elevated dry assembly plateau north of Unkal Cross.',
    isSimulated: true,
  },
  {
    id: 'sz-2',
    name: 'Nrupatunga Betta Safe Assembly Zone (SIMULATED)',
    nodeId: 'n9',
    lat: NODE_LOOKUP['n9'].lat,
    lng: NODE_LOOKUP['n9'].lng,
    radiusMeters: 300,
    elevationMeters: 658,
    capacityPeople: 950,
    description: 'Highest dry hilltop staging area north of Vidyanagar.',
    isSimulated: true,
  },
  {
    id: 'sz-3',
    name: 'Keshwapur Ridge Safe Zone (SIMULATED)',
    nodeId: 'n15',
    lat: NODE_LOOKUP['n15'].lat,
    lng: NODE_LOOKUP['n15'].lng,
    radiusMeters: 240,
    elevationMeters: 650,
    capacityPeople: 550,
    description: 'Dry eastern ridge assembly area with water tanker point.',
    isSimulated: true,
  },
];

const h1Pos = edgeMidpoint('n5', 'n8');
const h2Pos = edgeMidpoint('n2', 'n5');
const h3Pos = edgeMidpoint('n8', 'n17');
const h4Pos = edgeMidpoint('n4', 'n5');
const h5Pos = edgeMidpoint('n6', 'n9');

export const SYNTHETIC_INITIAL_HAZARDS: HazardReport[] = [
  {
    id: 'haz-1',
    title: 'Tolankere–Vidyanagar Road Flooded (SIMULATED)',
    type: 'bridge_submerged',
    severity: 'high',
    status: 'verified',
    lat: h1Pos.lat,
    lng: h1Pos.lng,
    affectedEdgeIds: ['e10'],
    snapDistanceMeters: 0,
    description: 'Overflow from Tolankere Tank covering road deck. Impassable for vehicles.',
    reportedBy: 'Hubballi Field Patrol (Simulated)',
    reportedAt: '2026-12-12T09:15:00Z',
    reviewedAt: '2026-12-12T09:20:00Z',
    reviewNotes: 'Confirmed unsafe in simulation; route planner avoids this road.',
    isSimulated: true,
  },
  {
    id: 'haz-2',
    title: 'Waterlogging on Unkal–Tolankere Feeder Rd (SIMULATED)',
    type: 'flash_flood',
    severity: 'medium',
    status: 'verified',
    lat: h2Pos.lat,
    lng: h2Pos.lng,
    affectedEdgeIds: ['e4'],
    snapDistanceMeters: 0,
    description: 'Standing storm water slowing traffic; use caution or higher bypass.',
    reportedBy: 'Public Report — Unkal (Simulated)',
    reportedAt: '2026-12-12T09:40:00Z',
    reviewedAt: '2026-12-12T09:55:00Z',
    reviewNotes: 'Confirmed moderate waterlogging; higher route risk score applied.',
    isSimulated: true,
  },
  {
    id: 'haz-3',
    title: 'Downed Powerline near Vidyanagar–Deshpande Rd (SIMULATED)',
    type: 'downed_powerline',
    severity: 'critical',
    status: 'pending',
    lat: h3Pos.lat,
    lng: h3Pos.lng,
    affectedEdgeIds: ['e18'],
    snapDistanceMeters: 0,
    description: 'Reported fallen electricity cable across lane near Shirur Park. Awaiting review.',
    reportedBy: 'Public Report — Vidyanagar (Simulated)',
    reportedAt: '2026-12-12T11:20:00Z',
    isSimulated: true,
  },
  {
    id: 'haz-4',
    title: 'Storm Drain Overflow on Gokul Road Main (SIMULATED)',
    type: 'road_washout',
    severity: 'low',
    status: 'pending',
    lat: h4Pos.lat,
    lng: h4Pos.lng,
    affectedEdgeIds: ['e8'],
    snapDistanceMeters: 0,
    description: 'Drain water and branches on outer lane near Gokul Road.',
    reportedBy: 'Public Report — Gokul Rd (Simulated)',
    reportedAt: '2026-12-12T11:32:00Z',
    isSimulated: true,
  },
  {
    id: 'haz-5',
    title: 'Unconfirmed Road Slide near KLE–Nrupatunga (SIMULATED)',
    type: 'landslide',
    severity: 'high',
    status: 'rejected',
    lat: h5Pos.lat,
    lng: h5Pos.lng,
    affectedEdgeIds: ['e12'],
    snapDistanceMeters: 0,
    description: 'Checked by road crew; roadway is clear and safe for travel.',
    reportedBy: 'Unverified Tip (Simulated)',
    reportedAt: '2026-12-12T08:50:00Z',
    reviewedAt: '2026-12-12T09:10:00Z',
    reviewNotes: 'Marked Not Confirmed after field inspection.',
    isSimulated: true,
  },
];

export const SYNTHETIC_EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'ec-1',
    agency: 'Hubballi Flood Control Room [DEMO ONLY]',
    role: 'Simulated Disaster Coordination Helpdesk (Real India Emergency: 112)',
    phone: 'DEMO: +91-836-000-0199',
    radioChannel: 'Simulated VHF Ch 16',
    available24x7: true,
    isSimulated: true,
  },
  {
    id: 'ec-2',
    agency: 'Rescue & Boat Extraction Team [DEMO ONLY]',
    role: 'Simulated Waterlogged Area Rescue (Real Disaster Helpline: 1077)',
    phone: 'DEMO: +91-836-000-0112',
    radioChannel: 'Simulated Rescue Ch 3',
    available24x7: true,
    isSimulated: true,
  },
  {
    id: 'ec-3',
    agency: 'Hubballi Medical & Ambulance [DEMO ONLY]',
    role: 'Simulated Medical Aid Desk (Real Ambulance in India: 108)',
    phone: 'DEMO: +91-836-000-0108',
    radioChannel: 'Simulated Medical Net 1',
    available24x7: true,
    isSimulated: true,
  },
  {
    id: 'ec-4',
    agency: 'Relief Centre Supply Desk [DEMO ONLY]',
    role: 'Simulated Beds, Food & Drinking Water Support',
    phone: 'DEMO: +91-836-000-0144',
    radioChannel: 'Simulated Supply Desk 2',
    available24x7: true,
    isSimulated: true,
  },
  {
    id: 'ec-5',
    agency: 'Power & Road Hazard Desk [DEMO ONLY]',
    role: 'Simulated Downed Powerlines & Road Closures',
    phone: 'DEMO: +91-836-000-0177',
    radioChannel: 'Simulated Utility Ops 4',
    available24x7: true,
    isSimulated: true,
  },
];
