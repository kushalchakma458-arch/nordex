import { useEffect } from 'react';
import { MapContainer, TileLayer, Polygon, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

const createPinIcon = (severity, status) => {
    const color =
        status === 'resolved'
            ? '#14b8a6' // Teal when incident is resolved
            : status === 'dispatched'
                ? '#10b981' // Emerald green when rescue dispatched
                : severity >= 4
                    ? '#ef4444' // Critical red
                    : severity === 3
                        ? '#f97316' // High orange
                        : '#3b82f6'; // Moderate blue

    return L.divIcon({
        className: 'custom-pin',
        html: `<div style="background:${color};width:18px;height:18px;border-radius:50%;border:3px solid white;box-shadow:0 0 10px rgba(0,0,0,0.5);"></div>`,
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

function FlyToSelected({ coords }) {
    const map = useMap();
    useEffect(() => {
        if (coords?.flyTo) {
            map.flyTo([coords.lat, coords.lng], 15, { duration: 1.2 });
        }
    }, [coords, map]);
    return null;
}

export default function FloodMap({ hazardZones, incidents, selectedCoords, onSelectLocation }) {
    const guwahatiCenter = [26.185, 91.75];
    const validIncidents = incidents.filter((inc) => inc.status !== 'rejected');

    return (
        <MapContainer center={guwahatiCenter} zoom={12} className="h-full w-full">
            <TileLayer
                attribution='&copy; OpenStreetMap contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapClickSelector onSelectLocation={onSelectLocation} />
            <FlyToSelected coords={selectedCoords} />

            {/* Assam Flood Hazard Polygons from MongoDB */}
            {hazardZones.map((zone) => {
                const positions = zone.geometry.coordinates[0].map(([lng, lat]) => [lat, lng]);
                const isCritical = zone.riskLevel === 'critical';

                return (
                    <Polygon
                        key={zone._id}
                        positions={positions}
                        pathOptions={{
                            color: isCritical ? '#dc2626' : '#ea580c',
                            fillColor: isCritical ? '#ef4444' : '#f97316',
                            fillOpacity: 0.22,
                            weight: 2,
                        }}
                    >
                        <Popup>
                            <div className="text-sm">
                                <p className="font-bold text-slate-900">{zone.district}</p>
                                <p className="uppercase text-xs font-semibold text-red-600">
                                    Risk Level: {zone.riskLevel}
                                </p>
                            </div>
                        </Popup>
                    </Polygon>
                );
            })}

            {/* Temporary Marker where user clicked or used GPS */}
            {selectedCoords && (
                <Marker
                    position={[selectedCoords.lat, selectedCoords.lng]}
                    icon={L.divIcon({
                        className: 'selected-pin',
                        html: `<div style="background:#eab308;width:20px;height:20px;border-radius:50%;border:3px solid #1e293b;"></div>`,
                        iconSize: [20, 20],
                        iconAnchor: [10, 10],
                    })}
                >
                    <Popup>
                        New Incident Pin ({selectedCoords.lat.toFixed(4)}, {selectedCoords.lng.toFixed(4)})
                    </Popup>
                </Marker>
            )}

            {/* Live Verified Incidents Only (AI-rejected spam excluded) */}
            {validIncidents.map((inc) => {
                const [lng, lat] = inc.location.coordinates;
                return (
                    <Marker
                        key={inc._id}
                        position={[lat, lng]}
                        icon={createPinIcon(inc.aiVerification?.severityLevel || 2, inc.status)}
                    >
                        <Popup maxWidth={260}>
                            <div className="space-y-1.5 text-xs">
                                <img
                                    src={inc.imageUrl}
                                    alt={inc.title}
                                    className="w-full h-28 object-cover rounded"
                                />
                                <div className="flex items-center justify-between gap-1">
                                    <span className="font-bold text-sm text-slate-900">{inc.title}</span>
                                    <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-semibold shrink-0">
                                        Sev {inc.aiVerification?.severityLevel}/5
                                    </span>
                                </div>
                                <p className="text-slate-600">{inc.aiVerification?.aiSummary}</p>
                                <p className="text-emerald-700 font-medium">
                                    Guidance: {inc.aiVerification?.emergencyGuidance}
                                </p>
                                {inc.dispatchedResources?.length > 0 && (
                                    <p className="text-slate-800 font-medium pt-1 border-t border-slate-200">
                                        Resources ({inc.status}): {inc.dispatchedResources.join(', ')}
                                    </p>
                                )}
                            </div>
                        </Popup>
                    </Marker>
                );
            })}
        </MapContainer>
    );
}