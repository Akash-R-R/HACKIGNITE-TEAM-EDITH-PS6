# 🌊 FLOODGUARD — Smart Flood Management & Emergency Response System

**A technology-driven platform for flood reporting, hazard monitoring, safe route navigation and relief centre management.**

FLOODGUARD is a web-based flood management and emergency response application designed to support citizens, emergency control teams and relief centre administrators during flood-related emergencies.

The platform brings together real-time flood information, hazard reporting, route planning, shelter availability and emergency resource management through a unified interface.

---

## 📌 Project Overview

During floods and other natural disasters, access to accurate information, safe transportation routes and available relief facilities is essential.

FLOODGUARD aims to bridge the gap between citizens and emergency response teams by providing a centralized digital platform.

The application consists of three operational modules:

1. **Public Portal** – For citizens to report hazards, find safe routes and locate nearby relief centres.
2. **Emergency Control Dashboard** – For emergency authorities to verify reports, monitor hazards and manage road closures.
3. **Relief Centre Dashboard** – For relief centre staff to manage occupancy, supplies and centre availability.

---

## ✨ Key Features

### 1. Public Portal

Designed for citizens who need emergency information and assistance.

- Find safe routes to relief centres.
- Interactive flood and hazard map.
- Report flood-related problems.
- Submit hazard reports with descriptions and photographs.
- View nearby relief centres.
- Check shelter availability.
- View bed occupancy, food supplies and medical resource availability.
- Access emergency information.

### 2. Emergency Control Dashboard

A centralized monitoring interface for authorized emergency control personnel.

- Overview of emergency information.
- View submitted public hazard reports.
- Verify or reject reported hazards.
- Review report severity and descriptions.
- View confirmed hazards on an interactive map.
- Manage manual road closures.
- Monitor reported flood situations.
- Manage emergency information.

### 3. Relief Centre Dashboard

A dedicated workspace for authorized relief centre personnel.

- View assigned relief centre information.
- Monitor total bed capacity.
- Update occupied bed count.
- Manage food supply information.
- Manage medical supply information.
- Update centre availability.
- Maintain private staff shift notes.
- View centre operational information.

### 4. Interactive Flood Map

FLOODGUARD integrates interactive mapping using Leaflet.

Features include:

- Interactive geographical map.
- Relief centre markers.
- Flood hazard visualization.
- Confirmed hazard information.
- Road closure visualization.
- Map-based location selection.
- Route visualization.

### 5. Safe Route Calculation

The application incorporates route calculation and hazard avoidance.

- Route calculation using OpenRouteService (ORS).
- Hazard-aware route selection.
- Alternative route visualization.
- Turn-by-turn route directions.
- Road closure awareness.
- Offline route calculation using a local graph and Dijkstra's algorithm.
- Route validation against known hazards.

### 6. Role-Based Authentication

Supabase Authentication is used for staff access.

The application supports two staff roles:

| Role | Permissions |
|---|---|
| Emergency Control | Hazard verification, road closure management and emergency monitoring |
| Relief Staff | Assigned centre management and private centre information |

Public users can access the Public Portal without staff authentication.

Staff access is protected through role-based authorization and database Row Level Security (RLS).

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| React 19 | Frontend development |
| TypeScript | Type-safe application development |
| Vite | Development server and build tool |
| Tailwind CSS | Styling and responsive UI |
| Supabase | Authentication and database backend |
| PostgreSQL | Relational database |
| Leaflet | Interactive maps |
| OpenStreetMap | Map tiles |
| OpenRouteService | Route calculation |
| Node.js | Backend proxy services |
| Dijkstra's Algorithm | Offline route calculation |

---

## 🏗️ Project Architecture

```text
FLOODGUARD/
│
├── public/
│
├── server/
│   └── orsProxy.mjs
│
├── src/
│   ├── components/
│   │   ├── LandingPage.tsx
│   │   ├── CitizenWorkspace.tsx
│   │   ├── ControlRoomWorkspace.tsx
│   │   ├── ReliefCentreWorkspace.tsx
│   │   ├── CrisisMap.tsx
│   │   ├── StaffLoginPage.tsx
│   │   └── AccessDeniedPage.tsx
│   │
│   ├── context/
│   │   ├── AuthContext.tsx
│   │   └── FloodGuardContext.tsx
│   │
│   ├── engine/
│   │   ├── dijkstra.ts
│   │   ├── graphEngine.ts
│   │   ├── hazardAvoidance.ts
│   │   └── routeValidator.ts
│   │
│   ├── lib/
│   │   └── supabaseClient.ts
│   │
│   ├── services/
│   │   ├── authService.ts
│   │   ├── supabaseDataService.ts
│   │   └── orsRoutingService.ts
│   │
│   ├── storage/
│   │   └── localStore.ts
│   │
│   ├── types/
│   │
│   └── utils/
│
├── supabase/
│   └── migrations/
│
├── .env.example
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

*Note: This is an overview of the main project structure; individual filenames may vary as development progresses.*

---

## ⚙️ Installation and Setup

### Prerequisites

Install the following:

- Node.js (LTS recommended)
- npm
- Git
- Supabase account
- OpenRouteService API key

### Step 1: Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

Navigate into the project:

```bash
cd FloodGuard
```

### Step 2: Install dependencies

```bash
npm install
```

### Step 3: Configure environment variables

Create a `.env` file in the root directory.

Add:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key

ORS_API_KEY=your_openrouteservice_api_key
ORS_PROXY_PORT=3001
```

**Important:** Never upload your `.env` file or expose private API keys in GitHub.

### Step 4: Start the development server

```bash
npm run dev
```

To access the application from another device on the same Wi-Fi:

```bash
npm run dev -- --host 0.0.0.0
```

### Step 5: Build the application

```bash
npm run build
```

---

## 🔐 Security

FLOODGUARD uses role-based authentication and access control.

Security considerations include:

- Supabase Authentication for staff login.
- Role-based dashboard access.
- Row Level Security for database protection.
- Separate permissions for Emergency Control and Relief Centre staff.
- Protected private relief centre information.
- Public and staff workspace separation.
- Environment variables for sensitive configuration.
- No service-role credentials in frontend code.

---

## 📱 Responsive Design

The application is designed to support:

- Desktop computers.
- Laptops.
- Tablets.
- Mobile browsers.

The responsive interface makes emergency information accessible across different devices.

---

## 🔄 Offline Support

FLOODGUARD incorporates local storage and offline fallback mechanisms.

Current offline-oriented functionality includes:

- Local application state persistence.
- Cached emergency directory information.
- Local road graph.
- Dijkstra-based fallback route calculation.

Some features requiring Supabase or external APIs require an active internet connection.

---

## 🚧 Current Development Status

| Module | Status |
|---|---|
| Public Portal | Implemented |
| Emergency Control Dashboard | Implemented |
| Relief Centre Dashboard | Implemented |
| Staff Authentication | Implemented |
| Role-Based Access | Implemented in application |
| Interactive Flood Map | Implemented |
| Hazard Reporting | Implemented |
| Hazard Verification | Implemented |
| Route Calculation | Implemented |
| Hazard Avoidance | Implemented |
| Relief Centre Management | Implemented |
| Offline Fallback | Implemented |
| Volunteer Network | Planned |
| Volunteer Registration | Planned |
| Volunteer Task Assignment | Planned |
| Volunteer Coordination Map | Planned |

*Note: Actual live database availability depends on the Supabase migration and configuration status.*

---

## 🔮 Future Enhancements

The following features are planned for future development:

### Volunteer Network

- Volunteer registration and authentication.
- Volunteer skill and availability management.
- Emergency Control volunteer verification.
- Nearby volunteer discovery.
- Volunteer task assignment.
- Volunteer activity monitoring.
- Volunteer coordination map.

### Additional Improvements

- Real-time emergency notifications.
- Improved disaster analytics.
- Enhanced mobile experience.
- Advanced hazard prediction.
- Expanded offline capabilities.
- Improved emergency resource coordination.

---

## 🎯 Project Objective

FLOODGUARD aims to improve disaster preparedness and emergency response by connecting citizens, emergency authorities and relief centres through a unified digital platform.

The ultimate objective is to make emergency information more accessible, improve coordination and support safer decision-making during flood emergencies.

---

## 👥 Contributors

Developed as a collaborative project.

By: Team: Edith - Akash R, Chinmayi S, Pavitra D Naik

---

## 📄 License

This project is developed for educational and hackathon purposes.

Add an appropriate open-source license if you intend to distribute the source code publicly.

---

**FLOODGUARD — Smarter Coordination. Safer Communities. Stronger Response.** 🌊