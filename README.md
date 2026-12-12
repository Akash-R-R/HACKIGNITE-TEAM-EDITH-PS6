# 🌊 FloodGuard
### Disaster Relief Shelter Coordination & Flood-Safe Route Navigator

<p align="center">
  <b>HackIgnite 1.0 | Problem Statement PS06</b><br>
  <b>Team EDITH | JCET, Hubballi</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Hackathon-HackIgnite%201.0-blue?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Team-EDITH-purple?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Status-Development-orange?style=for-the-badge" />
</p>

---

## 🌍 Overview

**FloodGuard** (Hubballi SafeRoute) is a disaster-response and flood evacuation assistance platform developed for HackIgnite 1.0 – Problem Statement PS06.

During floods and other emergencies, people often struggle to identify safe roads, locate nearby relief shelters and determine whether those shelters have sufficient resources and accommodation.

Conventional navigation systems may recommend routes through flooded roads, blocked bridges or other dangerous areas without considering emergency conditions.

FloodGuard addresses this challenge through an integrated platform that combines interactive mapping, hazard reporting, intelligent route calculation and relief shelter coordination.

Our mission is to help citizens make informed evacuation decisions and improve emergency resource coordination.

## 🚨 Problem Statement

**PS06 – Disaster Relief Shelter Coordination & Flood-Safe Route Navigator**

Develop a disaster-response platform that aggregates verified road-hazard reports, dynamically calculates safer evacuation routes to available relief shelters, tracks shelter resources and provides access to critical emergency information even during low-connectivity situations.

## 💡 Our Solution

FloodGuard provides a unified platform connecting citizens, administrators and shelter managers.

The system aims to:

- Identify and visualize dangerous road conditions.
- Collect citizen-submitted hazard reports.
- Verify reported hazards before incorporating them into routing decisions.
- Calculate evacuation routes while avoiding confirmed hazards.
- Identify suitable open shelters with available capacity.
- Monitor shelter resources and availability.
- Preserve essential emergency information for offline access.

---

## ✨ Key Features

### 1. 🗺️ Interactive Crisis Map

- Interactive map powered by Leaflet.
- Visualization of relief shelters and safe zones.
- Location-based road hazard information.
- Severity-based hazard representation.
- Map-based emergency assistance.

### 2. ⚠️ Citizen Hazard Reporting

- Citizens can report dangerous road conditions.
- Reports include hazard category, severity and geographical location.
- Newly submitted reports enter a pending verification state.
- Administrators can review and verify submitted reports.
- Only verified reports should influence active routing decisions.

Supported hazard scenarios include:

- Waterlogged roads.
- Flooded streets.
- Blocked bridges.
- Downed power lines.

### 3. 🛣️ Intelligent Evacuation Routing

- Graph-based shortest-path calculation.
- Dijkstra / A* routing approach.
- Dynamic route costs based on hazard information.
- Pedestrian and vehicle routing scenarios.
- Identification of suitable relief shelters.
- Alternative route support through the routing integration.
- Turn-by-turn route instructions.

The routing system is designed to prioritize safer evacuation routes rather than simply choosing the shortest geographical distance.

### 4. 🏥 Relief Shelter Management

- Display available relief shelters.
- Maintain shelter information and locations.
- Track available beds and occupancy.
- Monitor essential supplies such as food and medical resources.
- Provide citizens with shelter availability information.

### 5. 👥 Role-Based Interfaces

| User | Responsibilities |
|---|---|
| Citizen | View hazards, report emergencies and find evacuation routes. |
| Administrator | Verify hazards and manage emergency information and shelters. |
| Shelter Manager | Update shelter capacity and resource availability. |

### 6. 📡 Offline Emergency Information

FloodGuard aims to preserve essential emergency information during network interruptions.

- Local storage of critical shelter information.
- Cached emergency contacts.
- Access to previously stored geographical information.
- Offline access to essential data.

*Note: Offline vector data and raster map tiles are separate. OpenStreetMap tiles require connectivity unless separately cached.*

---

## 🧠 Routing Algorithm

FloodGuard uses graph-based routing to calculate suitable evacuation paths.

The geographical network is represented using:

- **Nodes:** Road intersections and geographical points.
- **Edges:** Connections between road-network nodes.
- **Weights:** Travel distance and additional hazard-related costs.

### Routing Workflow

1. Obtain the citizen's geographical location.
2. Identify the nearest suitable road-network point.
3. Identify eligible relief shelters.
4. Evaluate road connectivity and verified hazards.
5. Calculate candidate evacuation routes.
6. Compare route costs and shelter availability.
7. Recommend an eligible evacuation route.
8. Return `no_safe_route` when no valid route is available.

### Hazard-Aware Route Optimization

The routing system is designed to account for:

- Flood severity.
- Blocked road segments.
- Dangerous road conditions.
- Shelter availability.
- Shelter operating status.

Confirmed blocked or high-severity hazards should prevent unsafe routes from being recommended.

---

## 🏗️ System Architecture

FloodGuard follows a modular application architecture.

### Major Modules

| Module | Responsibility |
|---|---|
| Frontend | User interfaces and application interaction |
| Map Engine | Geographical visualization |
| Graph Engine | Road-network representation |
| Routing Engine | Shortest-path computation |
| Hazard Management | Hazard reporting and verification |
| Shelter Management | Shelter availability and resources |
| Backend Proxy | Server-side routing API communication |
| Local Storage | Persistence of essential information |

### Application Workflow

```mermaid
flowchart TD
    A[User Opens FloodGuard] --> B[Interactive Crisis Map]
    B --> C{User Role}
    C -->|Citizen| D[View Hazards and Report]
    C -->|Administrator| E[Verify Reports and Manage Shelters]
    C -->|Shelter Manager| F[Update Shelter Resources]
    D --> G[Verified Hazard Information]
    E --> G
    F --> H[Shelter Availability]
    G --> I[Routing Engine]
    H --> I
    I --> J[Calculate Safe Evacuation Route]
    J --> K{Valid Route Available?}
    K -->|Yes| L[Display Recommended Route]
    K -->|No| M[Display No Safe Route]
```

---

## 🛠️ Technology Stack

| Technology | Usage |
|---|---|
| React 19 | Frontend application |
| Vite | Development and build environment |
| TypeScript | Type-safe development |
| Tailwind CSS 4 | UI styling |
| Leaflet | Interactive mapping |
| OpenStreetMap | Map data and visualization |
| OpenRouteService | External road-routing integration |
| Dijkstra / A* | Graph-based route calculation |
| Browser LocalStorage | Local data persistence |
| Node.js | Backend proxy runtime |
| Vitest | Automated testing |
| Lucide React | Interface icons |

---

## 🌐 OpenRouteService Integration

FloodGuard includes an OpenRouteService integration through a server-side proxy.

The proxy is designed to communicate with the routing service without exposing API credentials in frontend code.

### Integration Components

- Backend proxy server.
- GeoJSON route handling.
- Alternative route support.
- Turn-by-turn navigation instructions.
- Loading and error handling.
- Server-side API credential management.

### API Security

- API credentials must be stored in server-side environment variables.
- Never expose API keys in frontend source code.
- Never commit `.env` files.
- Use `.env.example` as the configuration reference.

---

## 📍 Dataset & Simulation

The project uses a simulated geographical and emergency dataset for demonstration and testing.

The current documented simulation scope includes:

- A custom Hubballi road network.
- Five sample relief shelters.
- Preset flood and road-blockage scenarios.
- Simulated shelter capacity and supply information.

### Sample Relief Shelters

1. BVB Indoor Stadium
2. KIMS Relief Camp
3. Keshwapur Community Hall
4. Old Hubballi Government School
5. Navanagar APMC Hall

*These are demonstration data points, not a live verified list of operational emergency shelters.*

---

## ⚙️ Installation & Setup

### Prerequisites

Install the following before running FloodGuard:

- Node.js
- npm
- Git
- Visual Studio Code (recommended)

### Step 1: Clone the Repository

```bash
git clone https://github.com/Akash-R-R/HACKIGNITE-TEAM-EDITH-PS6.git
```

### Step 2: Navigate to the Project

```bash
cd HACKIGNITE-TEAM-EDITH-PS6
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure Environment Variables

Refer to `.env.example` and configure the required server-side environment variables.

Keep your actual API credentials in a local `.env` file.

Never upload API secrets to GitHub.

### Step 5: Start the Backend Proxy

Open a terminal and execute:

```bash
npm run dev:proxy
```

### Step 6: Start the Frontend

Open another terminal in the project directory:

```bash
npm run dev
```

### Step 7: Open the Application

Open the local development URL displayed by Vite in your browser.

---

## 🧪 Testing

FloodGuard uses Vitest for automated testing.

Run the test suite:

```bash
npm test
```

Run the production build:

```bash
npm run build
```

Run TypeScript type checking:

```bash
npm run typecheck
```

### Important Testing Scenarios

- Hazard submission and verification.
- Route calculation.
- Hazard-aware route selection.
- Shelter availability.
- No-safe-route scenarios.
- Local data persistence.
- API proxy communication.
- Routing failure handling.
- Offline data accessibility.

---

## 🚀 Future Enhancements

- Real-time flood information integration.
- Advanced hazard polygon avoidance.
- Improved evacuation route optimization.
- Live shelter occupancy synchronization.
- SOS emergency assistance.
- Volunteer coordination and dispatch.
- Improved offline map support.
- Emergency notifications.
- Production deployment and real-world validation.

---

## 🔒 Safety & Reliability

FloodGuard is designed as an emergency assistance prototype.

- Unverified reports must not be treated as confirmed hazards.
- Shelter availability should be updated and validated.
- Unsafe routes should not be recommended.
- API failures should be handled gracefully.
- Offline data should be clearly distinguished from live information.

**FloodGuard is a demonstration platform and does not replace official emergency services or verified government evacuation instructions.**

---

## 👨‍💻 Team

### Team EDITH

**Hackathon:** HackIgnite 1.0  
**Problem Statement:** PS06  
**Institution:** JCET, Hubballi  
**Project:** FloodGuard

---

## 📂 Repository

**GitHub:**  
https://github.com/Akash-R-R/HACKIGNITE-TEAM-EDITH-PS6

---

## ❤️ Our Vision

> "When every second matters, finding a safer path can make all the difference."

**FloodGuard – Smarter Evacuation. Safer Communities.**
