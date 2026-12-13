import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Compass, Layers, LocateFixed, MapPinOff, Maximize2 } from 'lucide-react';
import { MAP_DEFAULT_CENTER, MAP_DEFAULT_ZOOM } from '../data/syntheticData';
import { useFloodGuard } from '../context/FloodGuardContext';
import type { HazardReport, MapLayerVisibility, Shelter } from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getShelterColor(shelter: Shelter): { bg: string; border: string; label: string } {
  const avail = shelter.totalBeds - shelter.occupiedBeds;
  if (shelter.status === 'open' && avail > 0) {
    return { bg: '#059669', border: '#6ee7b7', label: `${avail} beds` };
  }
  if (shelter.status === 'full' || (shelter.status === 'open' && avail <= 0)) {
    return { bg: '#d97706', border: '#fcd34d', label: 'FULL' };
  }
  return { bg: '#475569', border: '#94a3b8', label: 'CLOSED' };
}

function getHazardColor(hazard: HazardReport): string {
  if (hazard.status === 'rejected') return '#64748b';
  if (hazard.status === 'pending') return '#eab308';
  if (hazard.severity === 'critical' || hazard.severity === 'high') return '#ef4444';
  if (hazard.severity === 'medium') return '#f97316';
  return '#f59e0b';
}

function getHazardStatusLabel(status: HazardReport['status']): string {
  if (status === 'verified') return 'Confirmed Danger';
  if (status === 'pending') return 'Awaiting Confirmation';
  return 'Not Confirmed';
}

export function CrisisMap({
  heightClassName = 'h-[400px] sm:h-[480px] lg:h-full lg:min-h-[580px]',
}: {
  heightClassName?: string;
}) {
  const {
    state,
    computedGraph,
    routeResult,
    realRouteState,
    avoidanceZones,
    realOriginCoords,
    selectRealRouteAlternative,
    isOfflineEffective,
    mapPickMode,
    pickedHazardCoords,
    pickedHazardSnap,
    layerVisibility,
    mapFocusTarget,
    setMapPickMode,
    setPickedHazardCoords,
    setStartFromCoordinates,
    setPreferredShelterId,
    setActiveShelterManagerId,
    toggleLayer,
    reviewHazardReport,
  } = useFloodGuard();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layersRef = useRef<{
    safeZones: L.LayerGroup;
    roads: L.LayerGroup;
    route: L.LayerGroup;
    hazards: L.LayerGroup;
    shelters: L.LayerGroup;
    markers: L.LayerGroup;
  } | null>(null);

  const lastFittedKeyRef = useRef<string | null>(null);
  const [tileError, setTileError] = useState(false);
  const [snapBanner, setSnapBanner] = useState<string | null>(null);

  const mapClickStateRef = useRef({
    mapPickMode,
    setStartFromCoordinates,
    setPickedHazardCoords,
    setMapPickMode,
  });
  mapClickStateRef.current = {
    mapPickMode,
    setStartFromCoordinates,
    setPickedHazardCoords,
    setMapPickMode,
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: MAP_DEFAULT_CENTER,
      zoom: MAP_DEFAULT_ZOOM,
      zoomControl: true,
    });

    const safeZones = L.layerGroup().addTo(map);
    const roads = L.layerGroup().addTo(map);
    const route = L.layerGroup().addTo(map);
    const hazards = L.layerGroup().addTo(map);
    const shelters = L.layerGroup().addTo(map);
    const markers = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const current = mapClickStateRef.current;
      const coords = { lat: e.latlng.lat, lng: e.latlng.lng };
      if (current.mapPickMode === 'route_start') {
        const res = current.setStartFromCoordinates(coords);
        if (res) {
          setSnapBanner(
            `Location set to "${res.nodeName}" (${res.distanceMeters}m from your tap).`,
          );
        }
        current.setMapPickMode('none');
      } else if (current.mapPickMode === 'hazard_location') {
        current.setPickedHazardCoords(coords);
        setSnapBanner(null);
      }
    });

    mapRef.current = map;
    layersRef.current = { safeZones, roads, route, hazards, shelters, markers };

    const containerEl = mapContainerRef.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
          map.invalidateSize();
        })
        : null;
    if (resizeObserver && containerEl) {
      resizeObserver.observe(containerEl);
    }

    return () => {
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Pan map when requested by controls (e.g. Emergency Control Room "View on Map")
  useEffect(() => {
    if (!mapFocusTarget || !mapRef.current) return;
    mapRef.current.setView(
      [mapFocusTarget.lat, mapFocusTarget.lng],
      mapFocusTarget.zoom ?? 15,
      { animate: true },
    );
  }, [mapFocusTarget]);

  // Manage OpenStreetMap tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (isOfflineEffective) {
      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
        tileLayerRef.current = null;
      }
      return;
    }

    if (!tileLayerRef.current) {
      const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      });
      osm.on('tileerror', () => setTileError(true));
      osm.on('tileload', () => setTileError(false));
      osm.addTo(map);
      tileLayerRef.current = osm;
    }
  }, [isOfflineEffective]);

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;
    el.style.cursor = mapPickMode !== 'none' ? 'crosshair' : '';
  }, [mapPickMode]);

  useEffect(() => {
    const groups = layersRef.current;
    if (!groups) return;

    groups.safeZones.clearLayers();
    groups.roads.clearLayers();
    groups.route.clearLayers();
    groups.hazards.clearLayers();
    groups.shelters.clearLayers();
    groups.markers.clearLayers();

    // 1. Safe Assembly Zones
    if (layerVisibility.safeZones) {
      for (const sz of state.safeZones) {
        L.circle([sz.lat, sz.lng], {
          radius: sz.radiusMeters,
          color: '#10b981',
          weight: 2,
          dashArray: '4 4',
          fillColor: '#10b981',
          fillOpacity: 0.14,
        })
          .bindPopup(
            `<div class="text-xs space-y-1">
              <div class="font-bold text-emerald-700">Safe High Ground: ${escapeHtml(sz.name)}</div>
              <div>Elevation: ${sz.elevationMeters}m | Space for ~${sz.capacityPeople} people</div>
              <div class="text-fg-espresso">${escapeHtml(sz.description)}</div>
              <div class="text-[10px] font-bold text-orange-700 uppercase">Simulated Demonstration Data</div>
            </div>`,
          )
          .addTo(groups.safeZones);
      }
    }

    // 2. Road Network Edges & Intersections
    if (layerVisibility.roadNetwork) {
      for (const edge of computedGraph.edges) {
        const from = computedGraph.nodeMap[edge.from];
        const to = computedGraph.nodeMap[edge.to];
        if (!from || !to) continue;

        const isPickedEdge =
          pickedHazardSnap?.matched &&
          pickedHazardSnap.affectedEdgeIds.includes(edge.id);

        const hasRealRoute = realRouteState.status === 'success';
        let color = '#64748b';
        let weight = hasRealRoute ? 2.5 : 4;
        let dashArray: string | undefined;
        let opacity = hasRealRoute ? 0.42 : 0.82;

        if (edge.isBlocked) {
          color = '#ef4444';
          weight = 5;
          dashArray = '6 6';
          opacity = 0.95;
        } else if (
          edge.highestVerifiedSeverity === 'low' ||
          edge.highestVerifiedSeverity === 'medium'
        ) {
          color = '#f59e0b';
          weight = 5;
          opacity = 0.92;
        }

        if (isPickedEdge) {
          color = '#38bdf8';
          weight = 6.5;
          opacity = 1;
        }

        const line = L.polyline(
          [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ],
          { color, weight, dashArray, opacity },
        );

        const statusLabel = edge.isBlocked
          ? `BLOCKED — Do Not Use (${edge.blockReason ?? 'Road closed'})`
          : edge.highestVerifiedSeverity
            ? `Caution (${edge.highestVerifiedSeverity} danger — Route Risk Score ${edge.effectiveWeight})`
            : `Clear Road (Distance ${edge.distanceMeters}m)`;

        line.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-bold text-fg-chocolate">${escapeHtml(edge.name)}</div>
            <div>Connects: ${escapeHtml(from.name)} &harr; ${escapeHtml(to.name)}</div>
            <div>Length: ${edge.distanceMeters}m</div>
            <div class="font-semibold ${edge.isBlocked ? 'text-red-700' : edge.highestVerifiedSeverity ? 'text-orange-700' : 'text-emerald-700'}">${escapeHtml(statusLabel)}</div>
          </div>`,
        );
        line.addTo(groups.roads);
      }

      for (const node of computedGraph.nodes) {
        const isStart = node.id === state.startNodeId;
        L.circleMarker([node.lat, node.lng], {
          radius: isStart ? 7.5 : 4.5,
          color: isStart ? '#22d3ee' : '#cbd5e1',
          weight: isStart ? 3 : 1.5,
          fillColor: isStart ? '#0891b2' : '#1e293b',
          fillOpacity: 1,
        })
          .bindTooltip(`${node.name}`, {
            direction: 'top',
          })
          .addTo(groups.roads);
      }
    }

    // 2b. Confirmed Flood / Hazard Avoidance Zones (Red Polygons)
    if (layerVisibility.verifiedHazards) {
      for (const zone of avoidanceZones) {
        const ring = zone.polygon.coordinates[0];
        if (!ring || ring.length < 4) continue;
        const latLngPoly: L.LatLngExpression[] = ring.map(([lng, lat]) => [lat, lng]);
        L.polygon(latLngPoly, {
          color: '#ef4444',
          weight: 2,
          dashArray: '4 4',
          fillColor: '#dc2626',
          fillOpacity: 0.24,
        })
          .bindTooltip(
            `Confirmed Flood Zone: ${zone.label} (${zone.radiusMeters}m avoidance zone)`,
          )
          .addTo(groups.hazards);
      }
    }

    // 3. Active Route Polylines (Hazard-Aware OSM Road Geometry, Rejected Warning, or Local Dijkstra Fallback)
    if (realRouteState.rejectedRoutes.length > 0) {
      for (const blocked of realRouteState.rejectedRoutes) {
        if (blocked.latLngs.length < 2) continue;
        L.polyline(blocked.latLngs, {
          color: '#f43f5e',
          weight: 3.5,
          dashArray: '4 8',
          opacity: 0.65,
        })
          .bindTooltip(
            `Route Blocked by Confirmed Hazard (${blocked.validation?.intersectedZoneLabels.join(', ') ?? 'Flood Zone'}) — Do Not Use`,
          )
          .addTo(groups.route);
      }
    }

    if (realRouteState.status === 'success' && realRouteState.response) {
      const routes = realRouteState.response.routes;
      // Draw unselected alternatives first so active route sits on top
      routes.forEach((alt, idx) => {
        if (idx === realRouteState.selectedRouteIndex || alt.latLngs.length < 2) return;
        const altLine = L.polyline(alt.latLngs, {
          color: '#818cf8',
          weight: 4,
          dashArray: '6 6',
          opacity: 0.78,
        });
        altLine.bindTooltip(
          `Alternative Route: ${alt.label} (${(alt.distanceMeters / 1000).toFixed(2)} km, ${Math.max(1, Math.round(alt.durationSeconds / 60))} min) — click to switch`,
        );
        altLine.on('click', () => selectRealRouteAlternative(idx));
        altLine.addTo(groups.route);
      });

      const active = routes[realRouteState.selectedRouteIndex] ?? routes[0];
      if (active && active.latLngs.length >= 2) {
        L.polyline(active.latLngs, {
          color: '#083344',
          weight: 10,
          opacity: 0.78,
        }).addTo(groups.route);

        L.polyline(active.latLngs, {
          color: '#22d3ee',
          weight: 6,
          opacity: 1,
        })
          .bindTooltip(
            `${realRouteState.isHazardAware ? 'Hazard-Aware Route' : active.label}: ${(active.distanceMeters / 1000).toFixed(2)} km (${Math.max(1, Math.round(active.durationSeconds / 60))} min)`,
          )
          .addTo(groups.route);

        const fitKey = `${realRouteState.requestKey}:${realRouteState.selectedRouteIndex}`;
        const hasRecentFocus =
          mapFocusTarget !== null && Date.now() - mapFocusTarget.nonce < 1500;
        if (mapRef.current && lastFittedKeyRef.current !== fitKey) {
          lastFittedKeyRef.current = fitKey;
          if (!hasRecentFocus) {
            mapRef.current.fitBounds(L.latLngBounds(active.latLngs), {
              padding: [42, 42],
              maxZoom: 15,
              animate: true,
            });
          }
        }
      }
    } else if (
      realRouteState.status !== 'no_verified_route' &&
      routeResult.status === 'route_found'
    ) {
      const latlngs: L.LatLngExpression[] = [];
      for (const nodeId of routeResult.selectedRoute.nodePath) {
        const node = computedGraph.nodeMap[nodeId];
        if (node) latlngs.push([node.lat, node.lng]);
      }
      if (latlngs.length >= 2) {
        L.polyline(latlngs, {
          color: '#06b6d4',
          weight: 9,
          opacity: 0.28,
        }).addTo(groups.route);

        L.polyline(latlngs, {
          color: '#38bdf8',
          weight: 4.5,
          dashArray: '8 6',
          opacity: 0.9,
        }).addTo(groups.route);
      }
    }

    // User's Current Location Marker
    const startNode = computedGraph.nodeMap[state.startNodeId];
    const startCoords = realOriginCoords ?? startNode;
    if (startCoords) {
      const startIcon = L.divIcon({
        className: '',
        html: `<div style="background:#0891b2;border:2px solid #cffafe;color:#fff;font-size:11px;font-weight:800;padding:2px 8px;border-radius:9999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.5);">YOU</div>`,
        iconSize: [48, 24],
        iconAnchor: [24, 12],
      });
      L.marker([startCoords.lat, startCoords.lng], { icon: startIcon })
        .bindTooltip(
          realOriginCoords
            ? `Your Tapped/GPS Location (nearest node: ${startNode?.name ?? state.startNodeId})`
            : `Your Current Location: ${startNode?.name ?? state.startNodeId}`,
        )
        .addTo(groups.markers);
    }

    // 4. Reported Dangers
    for (const hazard of state.hazards) {
      if (hazard.status === 'verified' && !layerVisibility.verifiedHazards) continue;
      if (hazard.status === 'pending' && !layerVisibility.pendingHazards) continue;
      if (hazard.status === 'rejected' && !layerVisibility.rejectedHazards) continue;

      const color = getHazardColor(hazard);
      const isPending = hazard.status === 'pending';

      const marker = L.circleMarker([hazard.lat, hazard.lng], {
        radius: hazard.severity === 'critical' ? 10 : 8.5,
        color: '#0f172a',
        weight: 2,
        fillColor: color,
        fillOpacity: hazard.status === 'rejected' ? 0.45 : 0.95,
        dashArray: isPending ? '3 3' : undefined,
      });

      const affectedNames = hazard.affectedEdgeIds
        .map((id) => computedGraph.edgeMap[id]?.name ?? id)
        .join(', ');

      const popupContainer = document.createElement('div');
      popupContainer.className = 'text-xs space-y-1.5 min-w-[220px]';
      popupContainer.innerHTML = `
        <div class="font-bold text-fg-chocolate">${escapeHtml(hazard.title)}</div>
        <div class="flex gap-1.5 flex-wrap">
          <span style="background:${color};color:#fff;padding:1px 6px;border-radius:4px;font-weight:700;font-size:10px;">${escapeHtml(getHazardStatusLabel(hazard.status))}</span>
          <span style="background:#E6DCCB;color:#211A16;padding:1px 6px;border-radius:4px;text-transform:uppercase;font-size:10px;">Danger: ${escapeHtml(hazard.severity)}</span>
        </div>
        <div class="text-fg-espresso">${escapeHtml(hazard.description)}</div>
        <div class="text-[11px] font-semibold text-fg-coffee">Affected Road: ${escapeHtml(affectedNames)}</div>
      `;

      if (state.role === 'admin' && hazard.status === 'pending') {
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'flex gap-2 pt-1';

        const verifyBtn = document.createElement('button');
        verifyBtn.textContent = 'Confirm Danger';
        verifyBtn.className =
          'px-2.5 py-1.5 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700';
        verifyBtn.onclick = () => {
          reviewHazardReport(hazard.id, 'verified');
          marker.closePopup();
        };

        const rejectBtn = document.createElement('button');
        rejectBtn.textContent = 'Not Confirmed';
        rejectBtn.className =
          'px-2.5 py-1.5 rounded bg-fg-beige text-fg-chocolate font-semibold ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory';
        rejectBtn.onclick = () => {
          reviewHazardReport(hazard.id, 'rejected');
          marker.closePopup();
        };

        actionsDiv.appendChild(verifyBtn);
        actionsDiv.appendChild(rejectBtn);
        popupContainer.appendChild(actionsDiv);
      }

      marker.bindPopup(popupContainer).addTo(groups.hazards);
    }

    // 5. Relief Centres
    if (layerVisibility.shelters) {
      for (const shelter of state.shelters) {
        const badge = getShelterColor(shelter);
        const avail = Math.max(0, shelter.totalBeds - shelter.occupiedBeds);
        const isSelected =
          routeResult.status === 'route_found' &&
          routeResult.selectedRoute.shelterId === shelter.id;

        const icon = L.divIcon({
          className: '',
          html: `<div style="background:${badge.bg};border:2px solid ${isSelected ? '#22d3ee' : badge.border};color:#fff;font-size:11px;font-weight:700;padding:2px 7px;border-radius:6px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.55);">${isSelected ? '★ ' : ''}${escapeHtml(badge.label)}</div>`,
          iconSize: [78, 24],
          iconAnchor: [39, 12],
        });

        const marker = L.marker([shelter.lat, shelter.lng], { icon });
        const popupEl = document.createElement('div');
        popupEl.className = 'text-xs space-y-1.5 min-w-[230px]';
        popupEl.innerHTML = `
          <div class="font-bold text-fg-chocolate">${escapeHtml(shelter.name)}</div>
          <div class="text-fg-warm-grey">${escapeHtml(shelter.address)}</div>
          <div>Status: <strong class="uppercase">${escapeHtml(shelter.status)}</strong> | Free Beds: <strong>${avail} / ${shelter.totalBeds}</strong></div>
          <div>Food: ${shelter.foodSupplyUnits} units | Medical: ${shelter.medicalKits} kits</div>
          <div class="text-fg-warm-grey">Contact: ${escapeHtml(shelter.contactPhone)}</div>
        `;

        if (shelter.status === 'open' && avail > 0) {
          const routeBtn = document.createElement('button');
          routeBtn.textContent = 'Go to This Relief Centre';
          routeBtn.className =
            'mt-1 w-full rounded bg-fg-coffee px-2.5 py-1.5 font-semibold text-fg-ivory hover:bg-fg-chocolate';
          routeBtn.onclick = () => {
            setPreferredShelterId(shelter.id);
            marker.closePopup();
          };
          popupEl.appendChild(routeBtn);
        }

        if (state.role === 'shelter_manager') {
          const manageBtn = document.createElement('button');
          manageBtn.textContent = 'Manage This Relief Centre';
          manageBtn.className =
            'mt-1 w-full rounded bg-fg-beige px-2.5 py-1.5 font-semibold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory';
          manageBtn.onclick = () => {
            setActiveShelterManagerId(shelter.id);
            marker.closePopup();
          };
          popupEl.appendChild(manageBtn);
        }

        marker.bindPopup(popupEl).addTo(groups.shelters);
      }
    }

    // 6. Picked Danger Location Marker
    if (pickedHazardCoords) {
      const matched = Boolean(pickedHazardSnap?.matched);
      L.circleMarker([pickedHazardCoords.lat, pickedHazardCoords.lng], {
        radius: 8.5,
        color: matched ? '#38bdf8' : '#f43f5e',
        weight: 3,
        fillColor: matched ? '#0284c7' : '#e11d48',
        fillOpacity: 0.75,
      })
        .bindTooltip(
          matched
            ? `Affected Road: ${pickedHazardSnap?.edgeName} (${pickedHazardSnap?.distanceMeters}m)`
            : `Tap closer to a mapped road (within ${pickedHazardSnap?.thresholdMeters ?? 250}m)`,
          { permanent: true, direction: 'top' },
        )
        .addTo(groups.markers);
    }
  }, [
    avoidanceZones,
    computedGraph,
    layerVisibility,
    pickedHazardCoords,
    pickedHazardSnap,
    realOriginCoords,
    realRouteState,
    reviewHazardReport,
    routeResult,
    selectRealRouteAlternative,
    setActiveShelterManagerId,
    setPreferredShelterId,
    state.hazards,
    state.role,
    state.safeZones,
    state.shelters,
    state.startNodeId,
  ]);

  const handleRecenter = () => {
    mapRef.current?.setView(MAP_DEFAULT_CENTER, MAP_DEFAULT_ZOOM);
  };

  const handleFitRoute = () => {
    if (
      realRouteState.status === 'success' &&
      realRouteState.response
    ) {
      const active =
        realRouteState.response.routes[realRouteState.selectedRouteIndex] ??
        realRouteState.response.routes[0];
      if (active && active.latLngs.length >= 2) {
        mapRef.current?.fitBounds(L.latLngBounds(active.latLngs), {
          padding: [42, 42],
          maxZoom: 15,
          animate: true,
        });
      }
    }
  };

  const layerButtons: Array<{ key: keyof MapLayerVisibility; label: string }> = [
    { key: 'shelters', label: 'Relief Centres' },
    { key: 'safeZones', label: 'Safe Zones' },
    { key: 'roadNetwork', label: 'Roads' },
    { key: 'verifiedHazards', label: 'Confirmed Dangers' },
    { key: 'pendingHazards', label: 'Awaiting Review' },
    { key: 'rejectedHazards', label: 'Not Confirmed' },
  ];

  return (
    <div
      className={`relative flex ${heightClassName} flex-col overflow-hidden rounded-xl border border-fg-border bg-fg-ivory shadow-lg`}
    >
      {/* Map Layer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fg-border bg-fg-ivory/95 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-fg-espresso">
            <Layers className="h-3.5 w-3.5 text-fg-coffee" />
            Show:
          </span>
          {layerButtons.map(({ key, label }) => {
            const active = layerVisibility[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleLayer(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${active
                  ? 'bg-fg-coffee text-fg-ivory ring-1 ring-fg-chocolate'
                  : 'bg-fg-beige text-fg-espresso ring-1 ring-fg-border hover:bg-fg-sand'
                  }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {realRouteState.status === 'success' && (
            <button
              type="button"
              onClick={handleFitRoute}
              className="inline-flex items-center gap-1.5 rounded-md bg-fg-coffee px-2.5 py-1 text-xs font-semibold text-fg-ivory ring-1 ring-fg-chocolate hover:bg-fg-chocolate"
            >
              <Maximize2 className="h-3.5 w-3.5 text-fg-ivory" />
              <span>Fit Route</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRecenter}
            className="inline-flex items-center gap-1.5 rounded-md bg-fg-beige px-2.5 py-1 text-xs font-semibold text-fg-chocolate ring-1 ring-fg-border hover:bg-fg-chocolate hover:text-fg-ivory"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Center Hubballi</span>
          </button>
        </div>
      </div>

      {/* Interactive Pick Mode Banner */}
      {mapPickMode !== 'none' && (
        <div className="flex items-center justify-between gap-2 border-b border-fg-chocolate bg-fg-espresso px-3 py-2 text-xs sm:text-sm text-fg-ivory">
          <span className="inline-flex items-center gap-2 font-semibold">
            <LocateFixed className="h-4 w-4 shrink-0 text-fg-caramel" />
            {mapPickMode === 'route_start'
              ? 'Tap the map near where you are in Hubballi to set your starting location.'
              : 'Tap near the flooded or blocked road on the map (within 250m of a road line).'}
          </span>
          <button
            type="button"
            onClick={() => setMapPickMode('none')}
            className="shrink-0 rounded-md bg-fg-coffee px-2.5 py-1 text-xs font-bold text-fg-ivory hover:bg-fg-chocolate"
          >
            Cancel
          </button>
        </div>
      )}

      {snapBanner && (
        <div className="flex items-center justify-between border-b border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs sm:text-sm text-emerald-900">
          <span>{snapBanner}</span>
          <button
            type="button"
            onClick={() => setSnapBanner(null)}
            className="font-semibold text-emerald-700 hover:text-emerald-950"
          >
            OK
          </button>
        </div>
      )}

      {/* Map Container */}
      <div className="relative flex-1">
        <div ref={mapContainerRef} className="h-full w-full" />

        {(isOfflineEffective || tileError) && (
          <div className="pointer-events-none absolute right-3 top-3 z-[500] max-w-xs rounded-lg border border-fg-border bg-fg-ivory/95 px-3 py-2 text-xs text-fg-espresso shadow-lg">
            <div className="flex items-center gap-1.5 font-bold text-orange-700">
              <MapPinOff className="h-4 w-4 shrink-0" />
              <span>Street Map Background Offline</span>
            </div>
            <p className="mt-0.5 text-fg-warm-grey">
              Showing saved Hubballi roads, relief centres, safe zones, dangers, and safe routes.
            </p>
          </div>
        )}

        {/* Map Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-lg border border-fg-border bg-fg-ivory/95 px-3 py-2 text-[11px] sm:text-xs text-fg-espresso shadow-lg">
          <div className="mb-1 font-bold text-fg-chocolate">Map Guide</div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-4 bg-cyan-500" /> Hazard-Aware Route
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-1 w-4 border-t-2 border-dashed border-indigo-500" /> Alternative Route
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-600/35 ring-1 ring-red-600" /> Confirmed Flood Zone
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-1 w-4 border-t-2 border-dashed border-red-600" /> Route Blocked / Hazard
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded bg-emerald-600" /> Open Relief Centre
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" /> Awaiting Review
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
