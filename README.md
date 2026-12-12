# HACKIGNITE-TEAM-EDITH-PS6
Disaster Relief Shelter Coordination &amp; Flood-Safe Route Navigator for HackIgnite PS06 (Team EDITH). Aggregates verified road-hazard reports, computes dynamic hazard-avoiding routes to open shelters with live capacity, tracks relief resources, and caches critical data offline.
# Hubballi SafeRoute — Disaster Relief Shelter Coordination & Flood-Safe Route Navigator

**Event:** HackIgnite 1.0 (12–13 December 2026) | JCET, Hubballi  
**Problem Statement:** PS06 — Disaster Relief Shelter Coordination & Flood-Safe Route Navigator  
**Team:** Team EDITH  

---

## 1. Problem Statement
During severe monsoon flooding and urban emergencies, standard navigation apps continue routing citizens and rescue teams through submerged roads or downed power lines, while evacuees often reach relief shelters that have already exhausted bed capacity or medical supplies.

**Hubballi SafeRoute** is a crisis-response mapping and relief coordination web platform that aggregates verified road-hazard reports, calculates dynamic hazard-avoiding routes to open shelters with available beds, tracks live shelter resources, and caches critical shelter data offline for low-connectivity emergencies.

---

## 2. Features Implemented

### Core MVP Features (Mandatory)
1. **Interactive Crisis Map:** Displays active relief shelters, safe zones, and severity-tagged road hazards (waterlogged streets, blocked bridges, downed power lines) over a custom Hubballi road network.
2. **Citizen Hazard Reporting & Verification:** Citizens submit hazards with category, severity, and location. Reports enter a `Pending` state and must be verified through the Admin/Coordinator workflow before updating active routing weights.
3. **Hazard-Aware Safe Route Calculation:** Computes pedestrian and vehicle routes using weighted graph shortest-path routing (Dijkstra / A*) to the nearest open shelter with available bed capacity while avoiding confirmed blocked or high-severity segments.
4. **Shelter Resource Console & Offline Caching:** Allows shelter administrators to update bed occupancy, food stock, and medical supplies in real time, while caching the shelter directory and emergency contacts in `localStorage` for offline access.

### Optional Extensions *(keep only the ones your team built)*
- **SOS Rescue Pin Drop:** Stranded citizens can drop an SOS marker broadcasting headcount and urgent medical needs.
- **Volunteer Dispatch Board:** Matches registered volunteers with high-priority evacuation or supply-delivery requests.

---

## 3. Tech Stack & Architecture
- **Frontend:** [e.g., React + Vite / HTML, CSS, JavaScript]
- **Mapping:** Leaflet + OpenStreetMap (with Nominatim geocoding + offline local landmark search)
- **Routing Engine:** Custom Dijkstra / A* weighted graph router with Haversine distances and dynamic hazard cost multipliers
- **State & Offline Storage:** [e.g., Browser `localStorage` / Firebase / Supabase] with offline detection and simulated offline toggle

---

## 4. Synthetic Dataset & Simulation Scope
Per competition guidelines, no paid APIs or live emergency dispatch integrations are used. All geospatial and relief data is safely simulated using:
- A custom GPS-verified **Hubballi road graph** (major intersections and corridors avoiding water bodies and airport runways).
- **5 sample Hubballi relief shelters** (BVB Indoor Stadium, KIMS Relief Camp, Keshwapur Community Hall, Old Hubballi Govt School, Navanagar APMC Hall) with live capacity and supply states.
- Preset flood and road-blockage scenarios for testing.

---

## 5. How to Run Locally
```bash
# 1. Clone the repository
git clone [https://github.com/Akash-R-R/HACKIGNITE-TEAM-EDITH-PS6.git](https://github.com/Akash-R-R/HACKIGNITE-TEAM-EDITH-PS6.git)
cd HACKIGNITE-TEAM-EDITH-PS6

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
