import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Polygon, Marker, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { Layers, Eye, EyeOff } from 'lucide-react';
import L from 'leaflet';

const createPinIcon = (severity, status) => {
    const color =
        status === 'resolved'
            ? '#14b8a6' // Teal
            : status === 'delivered'
                ? '#06b6d4' // Cyan
                : status === 'dispatched'
                    ? '#10b981' // Emerald
                    : severity >= 4
                        ? '#ef4444' // Critical Red
                        : severity === 3
                            ? '#f97316' // Orange
                            : '#38bdf8'; // Sky Blue

    const pulseClass =
        status === 'verified' && severity >= 4 ? 'pin-critical-pulse' : '';

    return L.divIcon({
        className: 'custom-pin',
        html: `<div class="${pulseClass}" style="background:${color};width:18px;height:18px;border-radius:50%;border:2.5px solid #f8fafc;box-shadow:0 0 12px ${color};"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
    });
};

function MapClickSelector({ onSelectLocation }) {
    useMapEvents({
        click(e) {
            onSelectLocation({ lat: e.latlng.lat, lng: e.latlng.lng });
        },
    });
    return null;
}

function FlyToTarget({ coords, focusedIncident }) {
    const map = useMap();
    useEffect(() => {
        if (coords?.flyTo) {
            map.flyTo([coords.lat, coords.lng], 15, { duration: 1.1 });
        }
    }, [coords, map]);

    useEffect(() => {
        if (focusedIncident?.location?.coordinates) {
            const [lng, lat] = focusedIncident.location.coordinates;
            map.flyTo([lat, lng], 15, { duration: 1.0 });
        }
    }, [focusedIncident, map]);

    return null;
}

export default function FloodMap({
    hazardZones,
    incidents,
    selectedCoords,
    focusedIncident,
    onSelectLocation,
}) {
    const [darkTiles, setDarkTiles] = useState(true);
    const [showZones, setShowZones] = useState(true);

    const guwahatiCenter = [26.185, 91.75];
    const validIncidents = incidents.filter((inc) => inc.status !== 'rejected');

    // Keyless Esri Dark Gray Canvas & Standard OpenStreetMap
    const tileUrl = darkTiles
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const tileAttribution = darkTiles
        ? '&copy; Esri, HERE, Garmin, OpenStreetMap contributors'
        : '&copy; OpenStreetMap contributors';

    return (
        <div className="relative h-full w-full">
            <MapContainer center={guwahatiCenter} zoom={12} className="h-full w-full z-0">
                <TileLayer attribution={tileAttribution} url={tileUrl} />
                {darkTiles && (
                    <TileLayer
                        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
                        pane="overlayPane"
                    />
                )}
                <MapClickSelector onSelectLocation={onSelectLocation} />
                <FlyToTarget coords={selectedCoords} focusedIncident={focusedIncident} />

                {/* Assam Flood Hazard Polygons */}
                {showZones &&
                    hazardZones.map((zone) => {
                        const positions = zone.geometry.coordinates[0].map(([lng, lat]) => [lat, lng]);
                        const isCritical = zone.riskLevel === 'critical';

                        return (
                            <Polygon
                                key={zone._id}
                                positions={positions}
                                pathOptions={{
                                    color: isCritical ? '#f43f5e' : '#fb923c',
                                    fillColor: isCritical ? '#e11d48' : '#f97316',
                                    fillOpacity: darkTiles ? 0.22 : 0.24,
                                    weight: 2,
                                    dashArray: isCritical ? undefined : '5, 5',
                                }}
                                eventHandlers={{
                                    click: (e) => {
                                        onSelectLocation({ lat: e.latlng.lat, lng: e.latlng.lng });
                                    },
                                }}
                            >
                                <Tooltip sticky className="!bg-slate-900 !text-slate-100 !border-slate-700 !text-xs">
                                    {zone.district} ({zone.riskLevel?.toUpperCase()})
                                </Tooltip>
                                <Popup>
                                    <div className="text-xs space-y-1 p-0.5">
                                        <p className="font-bold text-slate-100 text-sm">{zone.district}</p>
                                        <span className="inline-block uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                            Risk Level: {zone.riskLevel}
                                        </span>
                                        <p className="text-slate-400 pt-1">
                                            Click anywhere inside to drop an incident pin.
                                        </p>
                                    </div>
                                </Popup>
                            </Polygon>
                        );
                    })}

                {/* Temporary Selected Pin */}
                {selectedCoords && (
                    <Marker
                        position={[selectedCoords.lat, selectedCoords.lng]}
                        icon={L.divIcon({
                            className: 'selected-pin',
                            html: `<div style="background:#facc15;width:22px;height:22px;border-radius:50%;border:3px solid #0f172a;box-shadow:0 0 14px #facc15;"></div>`,
                            iconSize: [22, 22],
                            iconAnchor: [11, 11],
                        })}
                    >
                        <Popup>
                            <div className="text-xs text-slate-200">
                                <p className="font-bold text-amber-300">Selected Incident Location</p>
                                <p className="text-slate-400">
                                    {selectedCoords.lat.toFixed(5)}, {selectedCoords.lng.toFixed(5)}
                                </p>
                            </div>
                        </Popup>
                    </Marker>
                )}

                {/* Verified Incidents */}
                {validIncidents.map((inc) => {
                    const [lng, lat] = inc.location.coordinates;
                    return (
                        <Marker
                            key={inc._id}
                            position={[lat, lng]}
                            icon={createPinIcon(inc.aiVerification?.severityLevel || 2, inc.status)}
                        >
                            <Popup maxWidth={270}>
                                <div className="space-y-2 text-xs text-slate-200">
                                    <img
                                        src={inc.imageUrl}
                                        alt={inc.title}
                                        className="w-full h-28 object-cover rounded-lg border border-slate-700"
                                    />
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-bold text-sm text-white">{inc.title}</span>
                                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-semibold shrink-0">
                                            Sev {inc.aiVerification?.severityLevel}/5
                                        </span>
                                    </div>
                                    <p className="text-slate-300 leading-relaxed">
                                        {inc.aiVerification?.aiSummary}
                                    </p>
                                    <p className="text-emerald-300 font-medium">
                                        Guidance: {inc.aiVerification?.emergencyGuidance}
                                    </p>
                                    {inc.dispatchedResources?.length > 0 && (
                                        <p className="text-sky-300 font-medium pt-1.5 border-t border-slate-700">
                                            Resources ({inc.status}): {inc.dispatchedResources.join(', ')}
                                        </p>
                                    )}
                                </div>
                            </Popup>
                        </Marker>
                    );
                })}
            </MapContainer>

            {/* Top-Right Floating Map Controls */}
            <div className="absolute top-3 right-3 z-[1000] flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => setShowZones((prev) => !prev)}
                    className="flex items-center gap-1.5 bg-slate-900/90 hover:bg-slate-800 backdrop-blur-md border border-slate-700/80 text-slate-200 text-xs font-medium px-3 py-1.5 rounded-lg shadow-lg transition"
                >
                    {showZones ? <Eye className="w-3.5 h-3.5 text-rose-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                    Hazard Zones
                </button>
                <button
                    type="button"
                    onClick={() => setDarkTiles((prev) => !prev)}
                    className="flex items-center gap-1.5 bg-slate-900/90 hover:bg-slate-800 backdrop-blur-md border border-slate-700/80 text-slate-200 text-xs font-medium px-3 py-1.5 rounded-lg shadow-lg transition"
                >
                    <Layers className="w-3.5 h-3.5 text-sky-400" />
                    {darkTiles ? 'Dark Map' : 'Street Map'}
                </button>
            </div>

            {/* Bottom-Right Floating Status Legend */}
            <div className="absolute bottom-6 right-4 z-[1000] bg-slate-900/95 backdrop-blur-md border border-slate-700/80 px-3 py-2 rounded-xl text-[11px] text-slate-300 shadow-xl space-y-1">
                <div className="font-semibold text-slate-400 uppercase tracking-wider text-[9px]">
                    Status Legend
                </div>
                <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Critical
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Dispatched
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" /> Delivered
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-teal-400 inline-block" /> Resolved
                    </span>
                </div>
            </div>
        </div>
    );
}