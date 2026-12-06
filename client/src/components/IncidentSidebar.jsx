import { useState } from 'react';
import {
    ShieldCheck,
    ShieldX,
    AlertTriangle,
    Truck,
    CheckCircle2,
    PackageCheck,
    X,
} from 'lucide-react';
import api from '../api/axios';

const AVAILABLE_RESOURCES = [
    'NDRF Inflatable Boat',
    'Medical Relief Kit',
    'Drinking Water & Ration',
    'Dewatering Pump',
    'Ambulance Unit',
];

export default function IncidentSidebar({ incidents, user, onDispatched }) {
    const [filter, setFilter] = useState('verified'); // 'verified' | 'rejected'
    const [activeDispatchId, setActiveDispatchId] = useState(null);
    const [selectedResources, setSelectedResources] = useState([
        'NDRF Inflatable Boat',
        'Medical Relief Kit',
    ]);
    const [customResource, setCustomResource] = useState('');
    const [submittingId, setSubmittingId] = useState(null);

    const verifiedList = incidents.filter((inc) => inc.status !== 'rejected');
    const rejectedList = incidents.filter((inc) => inc.status === 'rejected');
    const displayedIncidents = filter === 'verified' ? verifiedList : rejectedList;

    const isNgoOrAdmin = user?.role === 'ngo' || user?.role === 'admin';

    const openResourceSelector = (inc) => {
        setActiveDispatchId(inc._id);
        setSelectedResources(
            inc.dispatchedResources?.length
                ? inc.dispatchedResources
                : ['NDRF Inflatable Boat', 'Medical Relief Kit']
        );
        setCustomResource('');
    };

    const toggleResource = (item) => {
        setSelectedResources((prev) =>
            prev.includes(item) ? prev.filter((r) => r !== item) : [...prev, item]
        );
    };

    const addCustomResource = () => {
        const trimmed = customResource.trim();
        if (!trimmed) return;
        if (!selectedResources.includes(trimmed)) {
            setSelectedResources((prev) => [...prev, trimmed]);
        }
        setCustomResource('');
    };

    const handleConfirmDispatch = async (id) => {
        const finalResources =
            selectedResources.length > 0
                ? selectedResources
                : ['NDRF Inflatable Boat', 'Medical Relief Kit'];

        setSubmittingId(id);
        try {
            const { data } = await api.patch(`/incidents/${id}/dispatch`, {
                status: 'dispatched',
                resources: finalResources,
            });
            onDispatched(data);
            setActiveDispatchId(null);
        } catch (err) {
            alert(err.response?.data?.message || 'Dispatch failed');
        } finally {
            setSubmittingId(null);
        }
    };

    const handleMarkResolved = async (inc) => {
        setSubmittingId(inc._id);
        try {
            const { data } = await api.patch(`/incidents/${inc._id}/dispatch`, {
                status: 'resolved',
                resources: inc.dispatchedResources?.length
                    ? inc.dispatchedResources
                    : ['NDRF Inflatable Boat', 'Medical Relief Kit'],
            });
            onDispatched(data);
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to mark resolved');
        } finally {
            setSubmittingId(null);
        }
    };

    return (
        <aside className="w-96 bg-slate-900 border-l border-slate-800 flex flex-col h-full overflow-hidden">
            <div className="p-4 border-b border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="font-bold text-slate-100">Live Incident Feed</h2>
                        <p className="text-xs text-slate-400">Real-time AI-verified Assam crisis alerts</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-950 text-sky-300 border border-sky-800">
                        {verifiedList.length} Active
                    </span>
                </div>

                {/* Filter Tabs: Verified vs AI Rejected */}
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
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {displayedIncidents.length === 0 && (
                    <p className="text-xs text-slate-500 text-center py-10">
                        {filter === 'verified'
                            ? 'No verified incidents yet. Drop a pin on the map to report.'
                            : 'No spam or fake reports blocked by AI yet.'}
                    </p>
                )}

                {displayedIncidents.map((inc) => {
                    const sev = inc.aiVerification?.severityLevel || 2;
                    const isDispatched = inc.status === 'dispatched';
                    const isResolved = inc.status === 'resolved';
                    const isRejected = inc.status === 'rejected';
                    const isSelectingResources = activeDispatchId === inc._id;
                    const isBusy = submittingId === inc._id;

                    return (
                        <div
                            key={inc._id}
                            className={`border rounded-xl p-3 space-y-2 ${isRejected
                                    ? 'bg-red-950/20 border-red-900/60'
                                    : isResolved
                                        ? 'bg-slate-800/40 border-slate-700/60'
                                        : 'bg-slate-800/70 border-slate-700/80'
                                }`}
                        >
                            <div className="flex gap-2.5">
                                <img
                                    src={inc.imageUrl}
                                    alt={inc.title}
                                    className="w-20 h-20 object-cover rounded-lg shrink-0 bg-slate-950"
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-1">
                                        <h3 className="font-semibold text-sm text-slate-100 truncate">
                                            {inc.title}
                                        </h3>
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
                                    <p className="text-[11px] text-slate-400 truncate">{inc.addressText}</p>
                                    <div
                                        className={`flex items-center gap-1 mt-1 text-[11px] ${isRejected ? 'text-red-400' : 'text-emerald-400'
                                            }`}
                                    >
                                        {isRejected ? (
                                            <ShieldX className="w-3.5 h-3.5" />
                                        ) : (
                                            <ShieldCheck className="w-3.5 h-3.5" />
                                        )}
                                        <span>AI Confidence: {inc.aiVerification?.confidenceScore}%</span>
                                    </div>
                                </div>
                            </div>

                            <p className="text-xs text-slate-300 leading-relaxed">
                                {inc.aiVerification?.aiSummary}
                            </p>

                            {inc.aiVerification?.isDuplicate && !isRejected && (
                                <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-950/50 px-2 py-1 rounded">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Cluster alert: Similar report within 300m</span>
                                </div>
                            )}

                            {/* Dispatched Resource Tags & Assigned NGO */}
                            {inc.dispatchedResources?.length > 0 && !isRejected && (
                                <div className="space-y-1 bg-slate-900/70 border border-slate-700/60 rounded-lg p-2">
                                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                                        <span>Assigned Resources</span>
                                        {inc.assignedNgo?.name && (
                                            <span className="text-emerald-300 font-medium">
                                                {inc.assignedNgo.organization || inc.assignedNgo.name}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-1">
                                        {inc.dispatchedResources.map((res) => (
                                            <span
                                                key={res}
                                                className="text-[10px] bg-emerald-950/80 text-emerald-300 border border-emerald-800/70 px-1.5 py-0.5 rounded"
                                            >
                                                {res}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Custom Resource Selector Drawer */}
                            {isSelectingResources && isNgoOrAdmin && !isRejected && !isResolved && (
                                <div className="bg-slate-950 border border-emerald-700/60 rounded-lg p-2.5 space-y-2 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="font-semibold text-emerald-300">
                                            Select Rescue Resources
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
                                            const active = selectedResources.includes(item);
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

                                    <div className="flex gap-1.5">
                                        <input
                                            type="text"
                                            placeholder="Custom unit (e.g., Tarpaulin Roll)"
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

                                    <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleConfirmDispatch(inc._id)}
                                        className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold py-1.5 rounded-lg transition text-xs"
                                    >
                                        {isBusy ? 'Dispatching...' : `Confirm Dispatch (${selectedResources.length})`}
                                    </button>
                                </div>
                            )}

                            {/* Footer Status & NGO Actions */}
                            <div className="pt-1 flex items-center justify-between gap-2 border-t border-slate-700/60">
                                <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                                    Status:{' '}
                                    <span
                                        className={
                                            isRejected
                                                ? 'text-red-400'
                                                : isResolved
                                                    ? 'text-teal-300'
                                                    : isDispatched
                                                        ? 'text-emerald-400'
                                                        : 'text-sky-400'
                                        }
                                    >
                                        {inc.status}
                                    </span>
                                </span>

                                {!isRejected && isNgoOrAdmin && inc.status === 'verified' && !isSelectingResources && (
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
                                        onClick={() => handleMarkResolved(inc)}
                                        className="flex items-center gap-1 bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white text-xs font-semibold px-2.5 py-1 rounded-lg transition"
                                    >
                                        <PackageCheck className="w-3.5 h-3.5" />
                                        {isBusy ? 'Saving...' : 'Mark Resolved'}
                                    </button>
                                )}

                                {!isNgoOrAdmin && isDispatched && (
                                    <span className="flex items-center gap-1 text-xs text-emerald-400 font-medium">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Unit En Route
                                    </span>
                                )}

                                {isResolved && (
                                    <span className="flex items-center gap-1 text-xs text-teal-300 font-medium">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Resolved
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </aside>
    );
}