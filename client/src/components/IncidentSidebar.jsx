import { useState } from 'react';
import {
    ShieldCheck,
    ShieldX,
    AlertTriangle,
    Truck,
    CheckCircle2,
    PackageCheck,
    Clock,
    Users,
    UserCheck,
    Search,
    Navigation,
    Trash2,
    X,
    ThumbsUp,
    Warehouse,
} from 'lucide-react';
import api from '../api/axios';

const AVAILABLE_RESOURCES = [
    'NDRF Inflatable Boat',
    'Medical Relief Kit',
    'Drinking Water & Ration',
    'Dewatering Pump',
    'Tarpaulin & Shelter',
];

const ETA_PRESETS = [30, 60, 90, 180];

function formatFulfillmentStatus(inc) {
    if (inc.status !== 'resolved' && inc.status !== 'delivered') return null;

    const endTimestamp = inc.deliveredAt || inc.resolvedAt;
    const actualMinutes =
        endTimestamp && (inc.dispatchedAt || inc.createdAt)
            ? Math.max(
                1,
                Math.round(
                    (new Date(endTimestamp).getTime() -
                        new Date(inc.dispatchedAt || inc.createdAt).getTime()) /
                    60000
                )
            )
            : null;

    const targetMinutes = inc.estimatedFulfillmentMinutes || 90;
    const isOnTime = Boolean(inc.onTimeFulfillment);

    return {
        isOnTime,
        actualMinutes,
        targetMinutes,
    };
}

export default function IncidentSidebar({
    incidents,
    user,
    focusedIncidentId,
    onSelectIncident,
    onDispatched,
    onDeleted,
    onShowDispatchRoute,
}) {
    const [filter, setFilter] = useState('verified'); // 'verified' | 'rejected'
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'verified' | 'active' | 'resolved'
    const [searchQuery, setSearchQuery] = useState('');
    const [activeDispatchId, setActiveDispatchId] = useState(null);
    const [confirmingId, setConfirmingId] = useState(null);
    const [servedInput, setServedInput] = useState(10);
    const [resourceQuantities, setResourceQuantities] = useState({
        'NDRF Inflatable Boat': 2,
        'Medical Relief Kit': 5,
    });
    const [customResource, setCustomResource] = useState('');
    const [etaMinutes, setEtaMinutes] = useState(60);
    const [submittingId, setSubmittingId] = useState(null);
    const [nearestDepotMap, setNearestDepotMap] = useState({});
    const [loadingDepotId, setLoadingDepotId] = useState(null);

    const verifiedList = incidents.filter((inc) => inc.status !== 'rejected');
    const rejectedList = incidents.filter((inc) => inc.status === 'rejected');

    const baseList = filter === 'verified' ? verifiedList : rejectedList;
    const displayedIncidents = baseList.filter((inc) => {
        if (filter === 'verified') {
            if (statusFilter === 'verified' && inc.status !== 'verified') return false;
            if (
                statusFilter === 'active' &&
                inc.status !== 'dispatched' &&
                inc.status !== 'delivered'
            ) {
                return false;
            }
            if (statusFilter === 'resolved' && inc.status !== 'resolved') return false;
        }
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            const matchTitle = inc.title?.toLowerCase().includes(q);
            const matchAddress = inc.addressText?.toLowerCase().includes(q);
            const matchNeeds = (inc.requestedNeeds || []).some((n) => n.toLowerCase().includes(q));
            return matchTitle || matchAddress || matchNeeds;
        }
        return true;
    });

    const isNgoOrAdmin = user?.role === 'ngo' || user?.role === 'admin';

    const handleUpvote = async (inc) => {
        if (!user) {
            alert('Please log in to confirm incidents on the ground.');
            return;
        }
        setSubmittingId(inc._id);
        try {
            const { data } = await api.patch(`/incidents/${inc._id}/upvote`);
            onDispatched(data);
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to confirm incident');
        } finally {
            setSubmittingId(null);
        }
    };

    const handleFindNearestDepot = async (inc) => {
        if (!user) {
            alert('Please log in to query nearest relief staging bases.');
            return;
        }
        setLoadingDepotId(inc._id);
        try {
            const { data } = await api.get(`/incidents/${inc._id}/nearest-depot`);
            setNearestDepotMap((prev) => ({ ...prev, [inc._id]: data }));
            if (data?.depot?.location?.coordinates && inc.location?.coordinates) {
                const [dLng, dLat] = data.depot.location.coordinates;
                const [iLng, iLat] = inc.location.coordinates;
                onShowDispatchRoute?.({
                    incidentId: inc._id,
                    depotName: data.depot.name,
                    distanceKm: data.distanceKm,
                    from: [dLat, dLng],
                    to: [iLat, iLng],
                });
            }
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to locate nearest depot');
        } finally {
            setLoadingDepotId(null);
        }
    };

    const openResourceSelector = (inc) => {
        setActiveDispatchId(inc._id);
        const suggestedEta =
            inc.estimatedFulfillmentMinutes ||
            ((inc.aiVerification?.severityLevel || 2) >= 4 ? 45 : 90);
        setEtaMinutes(suggestedEta);

        if (inc.allocatedResources?.length > 0) {
            const nextMap = {};
            for (const item of inc.allocatedResources) {
                nextMap[item.name] = item.quantity || 1;
            }
            setResourceQuantities(nextMap);
        } else {
            setResourceQuantities({
                'NDRF Inflatable Boat': 1,
                'Drinking Water & Ration': Math.max(
                    1,
                    Math.ceil((inc.estimatedAffectedCount || 10) / 5)
                ),
            });
        }
        setCustomResource('');
    };

    const toggleResource = (name) => {
        setResourceQuantities((prev) => {
            const copy = { ...prev };
            if (Object.prototype.hasOwnProperty.call(copy, name)) {
                delete copy[name];
            } else {
                copy[name] = 1;
            }
            return copy;
        });
    };

    const updateQuantity = (name, qty) => {
        const safeQty = Math.max(1, parseInt(qty, 10) || 1);
        setResourceQuantities((prev) => ({ ...prev, [name]: safeQty }));
    };

    const addCustomResource = () => {
        const trimmed = customResource.trim();
        if (!trimmed) return;
        setResourceQuantities((prev) => ({
            ...prev,
            [trimmed]: prev[trimmed] || 1,
        }));
        setCustomResource('');
    };

    const handleConfirmDispatch = async (id) => {
        const entries = Object.entries(resourceQuantities);
        const allocatedPayload =
            entries.length > 0
                ? entries.map(([name, quantity]) => ({ name, quantity }))
                : [
                    { name: 'NDRF Inflatable Boat', quantity: 1 },
                    { name: 'Medical Relief Kit', quantity: 2 },
                ];

        const tagPayload = allocatedPayload.map((r) =>
            r.quantity > 1 ? `${r.quantity}x ${r.name}` : r.name
        );

        setSubmittingId(id);
        try {
            const { data } = await api.patch(`/incidents/${id}/dispatch`, {
                status: 'dispatched',
                resources: tagPayload,
                allocatedResources: allocatedPayload,
                estimatedFulfillmentMinutes: Math.max(5, parseInt(etaMinutes, 10) || 60),
            });
            onDispatched(data);
            setActiveDispatchId(null);
        } catch (err) {
            alert(err.response?.data?.message || 'Dispatch failed');
        } finally {
            setSubmittingId(null);
        }
    };

    const handleNgoStatusUpdate = async (inc, nextStatus) => {
        setSubmittingId(inc._id);
        try {
            const { data } = await api.patch(`/incidents/${inc._id}/dispatch`, {
                status: nextStatus,
                resources: inc.dispatchedResources,
                allocatedResources: inc.allocatedResources,
                estimatedFulfillmentMinutes: inc.estimatedFulfillmentMinutes,
            });
            onDispatched(data);
        } catch (err) {
            alert(err.response?.data?.message || `Failed to mark ${nextStatus}`);
        } finally {
            setSubmittingId(null);
        }
    };

    const openCitizenConfirm = (inc) => {
        setConfirmingId(inc._id);
        setServedInput(inc.estimatedAffectedCount || 10);
    };

    const handleCitizenConfirm = async (inc) => {
        setSubmittingId(inc._id);
        try {
            const { data } = await api.patch(`/incidents/${inc._id}/confirm-delivery`, {
                actualPeopleServed: Math.max(0, parseInt(servedInput, 10) || 0),
            });
            onDispatched(data);
            setConfirmingId(null);
        } catch (err) {
            alert(err.response?.data?.message || 'Confirmation failed');
        } finally {
            setSubmittingId(null);
        }
    };

    const handleDeleteIncident = async (inc) => {
        if (!window.confirm(`Delete "${inc.title}" permanently from the database?`)) return;
        setSubmittingId(inc._id);
        try {
            await api.delete(`/incidents/${inc._id}`);
            onDeleted?.(inc._id);
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to delete incident');
        } finally {
            setSubmittingId(null);
        }
    };

    const selectedEntries = Object.entries(resourceQuantities);

    return (
        <aside className="w-full h-full bg-slate-900/95 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-800 space-y-3 shrink-0">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="font-bold text-slate-100 text-sm tracking-wide">
                            Live Incident Feed
                        </h2>
                        <p className="text-[11px] text-slate-400">
                            Click any card to focus location on map
                        </p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-950 text-sky-300 border border-sky-800">
                        {verifiedList.length} Active
                    </span>
                </div>

                {/* Primary Tabs: Verified vs AI Rejected */}
                <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-lg text-xs">
                    <button
                        onClick={() => setFilter('verified')}
                        className={`py-1.5 rounded-md font-semibold transition ${filter === 'verified'
                            ? 'bg-slate-800 text-sky-300 shadow'
                            : 'text-slate-400 hover:text-slate-200'
                            }`}
                    >
                        Verified ({verifiedList.length})
                    </button>
                    <button
                        onClick={() => setFilter('rejected')}
                        className={`py-1.5 rounded-md font-semibold transition ${filter === 'rejected'
                            ? 'bg-red-950/80 text-red-300 shadow'
                            : 'text-slate-400 hover:text-slate-200'
                            }`}
                    >
                        AI Rejected ({rejectedList.length})
                    </button>
                </div>

                {/* Search + Status Sub-Filter */}
                <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        placeholder="Search area, title, or flood need..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                    />
                </div>

                {filter === 'verified' && (
                    <div className="flex gap-1.5 text-[11px]">
                        {[
                            { id: 'all', label: 'All' },
                            { id: 'verified', label: 'Awaiting' },
                            { id: 'active', label: 'En Route' },
                            { id: 'resolved', label: 'Resolved' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setStatusFilter(tab.id)}
                                className={`flex-1 py-1 rounded-md font-medium border transition ${statusFilter === tab.id
                                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                                    }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {displayedIncidents.length === 0 && (
                    <p className="text-xs text-slate-500 text-center py-10">
                        No matching incidents found.
                    </p>
                )}

                {displayedIncidents.map((inc) => {
                    const sev = inc.aiVerification?.severityLevel || 2;
                    const isDispatched = inc.status === 'dispatched';
                    const isDelivered = inc.status === 'delivered';
                    const isResolved = inc.status === 'resolved';
                    const isRejected = inc.status === 'rejected';
                    const isSelectingResources = activeDispatchId === inc._id;
                    const isConfirmingReceipt = confirmingId === inc._id;
                    const isBusy = submittingId === inc._id;
                    const isFocused = focusedIncidentId === inc._id;
                    const slaInfo = formatFulfillmentStatus(inc);
                    const depotInfo = nearestDepotMap[inc._id];

                    const confirmers = inc.confirmedBy || [];
                    const hasUpvoted =
                        Boolean(user) && confirmers.some((id) => String(id) === String(user._id));

                    const reporterId = inc.reportedBy?._id || inc.reportedBy;
                    const isReporter =
                        Boolean(user) &&
                        (String(reporterId) === String(user._id) ||
                            (user.email && inc.reportedBy?.email === user.email));

                    const accentBorder = isRejected
                        ? 'border-l-4 border-l-rose-600'
                        : isResolved
                            ? 'border-l-4 border-l-teal-400'
                            : isDelivered
                                ? 'border-l-4 border-l-cyan-400'
                                : isDispatched
                                    ? 'border-l-4 border-l-emerald-500'
                                    : sev >= 4
                                        ? 'border-l-4 border-l-rose-500'
                                        : 'border-l-4 border-l-amber-400';

                    return (
                        <div
                            key={inc._id}
                            className={`border rounded-xl p-3.5 space-y-2.5 transition ${accentBorder} ${isFocused
                                ? 'ring-1 ring-sky-400 bg-slate-800/90 border-slate-600'
                                : isRejected
                                    ? 'bg-red-950/20 border-red-900/60'
                                    : isResolved
                                        ? 'bg-slate-800/45 border-slate-700/70'
                                        : 'bg-slate-800/75 border-slate-700/80 hover:border-slate-600'
                                }`}
                        >
                            <div className="flex gap-3">
                                <img
                                    src={inc.imageUrl}
                                    alt={inc.title}
                                    onClick={() => onSelectIncident?.(inc)}
                                    className="w-20 h-20 object-cover rounded-lg shrink-0 bg-slate-950 cursor-pointer border border-slate-700/60"
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => onSelectIncident?.(inc)}
                                            className="font-semibold text-sm text-slate-100 hover:text-sky-300 truncate text-left flex items-center gap-1"
                                            title="Fly to incident on map"
                                        >
                                            <span className="truncate">{inc.title}</span>
                                            <Navigation className="w-3 h-3 text-slate-500 shrink-0" />
                                        </button>
                                        <span
                                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${isRejected
                                                ? 'bg-red-950 text-red-300 border border-red-800'
                                                : sev >= 4
                                                    ? 'bg-red-950 text-red-300 border border-red-800'
                                                    : 'bg-amber-950 text-amber-300 border border-amber-800'
                                                }`}
                                        >
                                            {isRejected ? 'BLOCKED' : `SEV ${sev}/5`}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{inc.addressText}</p>
                                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px]">
                                        <span
                                            className={`flex items-center gap-1 ${isRejected ? 'text-red-400' : 'text-emerald-400'
                                                }`}
                                        >
                                            {isRejected ? (
                                                <ShieldX className="w-3.5 h-3.5" />
                                            ) : (
                                                <ShieldCheck className="w-3.5 h-3.5" />
                                            )}
                                            <span>AI: {inc.aiVerification?.confidenceScore}%</span>
                                        </span>

                                        {!isRejected && (
                                            <span className="flex items-center gap-1 text-sky-300 font-medium">
                                                <Users className="w-3 h-3" />
                                                {isResolved && inc.actualPeopleServed !== null
                                                    ? `${inc.actualPeopleServed}/${inc.estimatedAffectedCount || 10} served`
                                                    : `~${inc.estimatedAffectedCount || 10}`}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <p className="text-xs text-slate-300 leading-relaxed">
                                {inc.aiVerification?.aiSummary}
                            </p>

                            {!isRejected && inc.requestedNeeds?.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {inc.requestedNeeds.map((need) => (
                                        <span
                                            key={need}
                                            className="text-[10px] bg-slate-900/95 text-sky-200 border border-slate-700/90 px-2 py-0.5 rounded-md"
                                        >
                                            {need}
                                        </span>
                                    ))}
                                </div>
                            )}

                            {/* Community Ground Confirmation + Nearest Staging Depot Quick Bar */}
                            {!isRejected && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                    <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleUpvote(inc)}
                                        className={`flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-lg border transition ${hasUpvoted
                                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                            : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:border-amber-500/60'
                                            }`}
                                    >
                                        <ThumbsUp className="w-3 h-3" />
                                        <span>Confirm on Ground ({confirmers.length})</span>
                                    </button>

                                    <button
                                        type="button"
                                        disabled={loadingDepotId === inc._id}
                                        onClick={() => handleFindNearestDepot(inc)}
                                        className="flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-indigo-950/70 hover:bg-indigo-900/70 border border-indigo-500/40 text-indigo-200 transition"
                                    >
                                        <Warehouse className="w-3 h-3 text-indigo-400" />
                                        <span>
                                            {loadingDepotId === inc._id ? 'Locating Hub...' : 'Nearest Hub'}
                                        </span>
                                    </button>
                                </div>
                            )}

                            {/* Nearest Depot Match Result Box */}
                            {depotInfo?.depot && !isRejected && (
                                <div className="bg-indigo-950/40 border border-indigo-500/40 rounded-lg p-2.5 text-[11px] space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-semibold text-indigo-200 truncate">
                                            {depotInfo.depot.name}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold shrink-0">
                                            {depotInfo.distanceKm} km away
                                        </span>
                                    </div>
                                    <div className="text-slate-300 flex flex-wrap gap-2 text-[10px]">
                                        <span>🚤 {depotInfo.depot.inventory?.rescueBoats ?? 0} boats</span>
                                        <span>•</span>
                                        <span>🩺 {depotInfo.depot.inventory?.medicalKits ?? 0} kits</span>
                                        <span>•</span>
                                        <span>📦 {depotInfo.depot.inventory?.rationPacks ?? 0} rations</span>
                                    </div>
                                </div>
                            )}

                            {inc.aiVerification?.isDuplicate && !isRejected && (
                                <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-950/50 px-2.5 py-1 rounded">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Cluster alert: Similar report within 300m</span>
                                </div>
                            )}

                            {/* Allocated Resources & SLA Window */}
                            {inc.dispatchedResources?.length > 0 && !isRejected && (
                                <div className="space-y-1.5 bg-slate-900/80 border border-slate-700/70 rounded-lg p-2.5">
                                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                                        <span>Allocated Resources</span>
                                        {inc.assignedNgo?.name && (
                                            <span className="text-emerald-300 font-medium truncate max-w-[190px]">
                                                {inc.assignedNgo.organization || inc.assignedNgo.name}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {inc.dispatchedResources.map((res) => (
                                            <span
                                                key={res}
                                                className="text-[10px] bg-emerald-950/80 text-emerald-300 border border-emerald-800/70 px-2 py-0.5 rounded"
                                            >
                                                {res}
                                            </span>
                                        ))}
                                    </div>

                                    {isDispatched && inc.estimatedFulfillmentMinutes && (
                                        <div className="flex items-center gap-1 text-[10px] text-amber-300 pt-0.5">
                                            <Clock className="w-3 h-3" />
                                            <span>Target Fulfillment: ~{inc.estimatedFulfillmentMinutes} mins</span>
                                        </div>
                                    )}

                                    {slaInfo && (
                                        <div className="flex items-center justify-between text-[10px] pt-0.5">
                                            <span
                                                className={`font-semibold ${slaInfo.isOnTime ? 'text-emerald-300' : 'text-rose-300'
                                                    }`}
                                            >
                                                {slaInfo.isOnTime
                                                    ? '✓ Delivered Within SLA'
                                                    : '⚠ Delayed Past Target ETA'}
                                            </span>
                                            {slaInfo.actualMinutes !== null && (
                                                <span className="text-slate-400">
                                                    {slaInfo.actualMinutes}m / {slaInfo.targetMinutes}m
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {isDelivered && (
                                        <div className="text-[10px] text-cyan-300 font-medium">
                                            ⏳ NGO marked delivered — awaiting citizen receipt confirmation
                                        </div>
                                    )}

                                    {isResolved && (
                                        <div className="text-[10px] font-medium flex items-center gap-1 text-teal-300">
                                            <UserCheck className="w-3 h-3" />
                                            {inc.citizenConfirmed
                                                ? `Citizen verified receipt (${inc.actualPeopleServed ?? inc.estimatedAffectedCount} people reached)`
                                                : 'Closed by Command'}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Citizen Receipt Confirmation Drawer */}
                            {isConfirmingReceipt && isReporter && (isDispatched || isDelivered) && (
                                <div className="bg-slate-950 border border-sky-600/70 rounded-lg p-3 space-y-2.5 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="font-semibold text-sky-300">
                                            Confirm Aid Received on Ground
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmingId(null)}
                                            className="text-slate-400 hover:text-white"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                        <span className="text-slate-300">People who received aid:</span>
                                        <input
                                            type="number"
                                            min={0}
                                            max={10000}
                                            value={servedInput}
                                            onChange={(e) => setServedInput(e.target.value)}
                                            className="w-20 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-right text-emerald-300"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleCitizenConfirm(inc)}
                                        className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold py-1.5 rounded-lg transition text-xs"
                                    >
                                        {isBusy ? 'Confirming...' : 'Verify Receipt & Close Incident'}
                                    </button>
                                </div>
                            )}

                            {/* NGO Resource Quantity + ETA Selector Drawer */}
                            {isSelectingResources && isNgoOrAdmin && !isRejected && !isResolved && (
                                <div className="bg-slate-950 border border-emerald-700/60 rounded-lg p-3 space-y-2.5 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="font-semibold text-emerald-300">
                                            Allocate Resources &amp; Target ETA
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setActiveDispatchId(null)}
                                            className="text-slate-400 hover:text-white"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5">
                                        {AVAILABLE_RESOURCES.map((item) => {
                                            const active = Object.prototype.hasOwnProperty.call(
                                                resourceQuantities,
                                                item
                                            );
                                            return (
                                                <button
                                                    key={item}
                                                    type="button"
                                                    onClick={() => toggleResource(item)}
                                                    className={`text-[11px] px-2 py-1 rounded border transition ${active
                                                        ? 'bg-emerald-700/40 border-emerald-500 text-emerald-200 font-medium'
                                                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                                                        }`}
                                                >
                                                    {active ? '✓ ' : '+ '}
                                                    {item}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {selectedEntries.length > 0 && (
                                        <div className="space-y-1.5 bg-slate-900/80 border border-slate-800 rounded p-2">
                                            {selectedEntries.map(([name, qty]) => (
                                                <div
                                                    key={name}
                                                    className="flex items-center justify-between gap-2 text-[11px]"
                                                >
                                                    <span className="text-slate-200 truncate">{name}</span>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <span className="text-slate-400">Qty:</span>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={500}
                                                            value={qty}
                                                            onChange={(e) =>
                                                                updateQuantity(name, e.target.value)
                                                            }
                                                            className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-center text-emerald-300"
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <div className="flex gap-1.5">
                                        <input
                                            type="text"
                                            placeholder="Custom unit (e.g., Jerrycans)"
                                            value={customResource}
                                            onChange={(e) => setCustomResource(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    addCustomResource();
                                                }
                                            }}
                                            className="flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-100 focus:outline-none focus:border-emerald-500"
                                        />
                                        <button
                                            type="button"
                                            onClick={addCustomResource}
                                            className="bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2 py-1 rounded text-[11px] font-medium"
                                        >
                                            Add
                                        </button>
                                    </div>

                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between text-[11px]">
                                            <span className="text-slate-400">
                                                Est. Time to Fulfill (mins)
                                            </span>
                                            <input
                                                type="number"
                                                min={5}
                                                max={1440}
                                                value={etaMinutes}
                                                onChange={(e) => setEtaMinutes(e.target.value)}
                                                className="w-16 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-right text-amber-300"
                                            />
                                        </div>
                                        <div className="flex gap-1">
                                            {ETA_PRESETS.map((mins) => (
                                                <button
                                                    key={mins}
                                                    type="button"
                                                    onClick={() => setEtaMinutes(mins)}
                                                    className={`flex-1 py-0.5 rounded text-[10px] border transition ${Number(etaMinutes) === mins
                                                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                                                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                                        }`}
                                                >
                                                    {mins}m
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleConfirmDispatch(inc._id)}
                                        className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold py-1.5 rounded-lg transition text-xs"
                                    >
                                        {isBusy
                                            ? 'Dispatching...'
                                            : `Confirm Dispatch (${selectedEntries.length} units · ${etaMinutes}m ETA)`}
                                    </button>
                                </div>
                            )}

                            {/* Footer Status, Actions, & Delete Button */}
                            <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-700/60">
                                <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                                    Status:{' '}
                                    <span
                                        className={
                                            isRejected
                                                ? 'text-red-400'
                                                : isResolved
                                                    ? 'text-teal-300'
                                                    : isDelivered
                                                        ? 'text-cyan-300'
                                                        : isDispatched
                                                            ? 'text-emerald-400'
                                                            : 'text-sky-400'
                                        }
                                    >
                                        {inc.status}
                                    </span>
                                </span>

                                <div className="flex items-center gap-1.5">
                                    {!isRejected &&
                                        isNgoOrAdmin &&
                                        inc.status === 'verified' &&
                                        !isSelectingResources && (
                                            <button
                                                type="button"
                                                onClick={() => openResourceSelector(inc)}
                                                className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-2.5 py-1 rounded-lg transition"
                                            >
                                                <Truck className="w-3.5 h-3.5" />
                                                Dispatch Rescue
                                            </button>
                                        )}

                                    {!isRejected && isNgoOrAdmin && isDispatched && (
                                        <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleNgoStatusUpdate(inc, 'delivered')}
                                            className="flex items-center gap-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold px-2.5 py-1 rounded-lg transition"
                                        >
                                            <PackageCheck className="w-3.5 h-3.5" />
                                            {isBusy ? 'Saving...' : 'Mark Delivered'}
                                        </button>
                                    )}

                                    {!isRejected && isNgoOrAdmin && isDelivered && (
                                        <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleNgoStatusUpdate(inc, 'resolved')}
                                            className="flex items-center gap-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 text-[11px] font-semibold px-2 py-1 rounded-lg transition"
                                            title="Force close if reporter cannot confirm"
                                        >
                                            Force Close
                                        </button>
                                    )}

                                    {!isRejected &&
                                        !isNgoOrAdmin &&
                                        isReporter &&
                                        (isDispatched || isDelivered) &&
                                        !isConfirmingReceipt && (
                                            <button
                                                type="button"
                                                onClick={() => openCitizenConfirm(inc)}
                                                className="flex items-center gap-1 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-2.5 py-1 rounded-lg transition"
                                            >
                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                Confirm Aid Received
                                            </button>
                                        )}

                                    {!isNgoOrAdmin && !isReporter && (isDispatched || isDelivered) && (
                                        <span className="flex items-center gap-1 text-xs text-emerald-400 font-medium">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            {isDelivered ? 'Delivered' : 'Unit En Route'}
                                        </span>
                                    )}

                                    {isResolved && (
                                        <span className="flex items-center gap-1 text-xs text-teal-300 font-medium">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            {inc.citizenConfirmed ? 'Verified' : 'Resolved'}
                                        </span>
                                    )}

                                    {(isNgoOrAdmin || isReporter) && (
                                        <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleDeleteIncident(inc)}
                                            title="Delete incident from database"
                                            className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-red-950/80 border border-slate-700/70 hover:border-red-800 text-slate-400 hover:text-red-300 disabled:opacity-50 transition"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </aside>
    );
}