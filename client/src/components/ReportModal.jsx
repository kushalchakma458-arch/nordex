import { useEffect, useState } from 'react';
import { X, Camera, MapPin, Loader2, ImagePlus } from 'lucide-react';
import api from '../api/axios';
import { enqueueIncident } from '../utils/offlineQueue';
import { compressIncidentImage } from '../utils/imageCompression';

const COMMON_FLOOD_NEEDS = [
    'Safe Drinking Water',
    'Dry Rations & Food',
    'Medical & ORS Kit',
    'Tarpaulin & Shelter',
    'Rescue Boat / Dewatering',
];

const FLOOD_CATEGORIES = [
    { value: 'river_overflow', en: 'River Overflow / Flood', as: 'নৈৰ বানপানী / প্লাৱন' },
    { value: 'flash_flood', en: 'Flash Flood', as: 'হঠাৎ অহা বান (Flash Flood)' },
    { value: 'urban_waterlogging', en: 'Urban Waterlogging', as: 'নগৰীয়া কৃত্ৰিম বান' },
    { value: 'embankment_breach', en: 'Embankment Breach', as: 'মথাউৰি ভঙা' },
    { value: 'stranded_rescue', en: 'Stranded / Boat Rescue Needed', as: 'আৱদ্ধ লোক / নাও উদ্ধাৰ' },
];

const LABELS = {
    en: {
        modalTitle: 'Report Flood Incident',
        titleLabel: 'Incident Title',
        categoryLabel: 'Flood Type',
        landmarkLabel: 'Landmark / Area',
        affectedLabel: 'Est. People Affected',
        needsLabel: 'Urgent Requirements Needed',
        detailsLabel: 'Situation Details',
        photoLabel: 'On-Ground Photo Proof',
        takePhoto: 'Take Photo',
        uploadFile: 'Upload File',
        submit: 'Submit & Verify Report',
    },
    as: {
        modalTitle: 'বানপানীৰ ঘটনাৰ খবৰ দিয়ক',
        titleLabel: 'ঘটনাৰ শিৰোনাম',
        categoryLabel: 'বানপানীৰ প্ৰকাৰ',
        landmarkLabel: 'স্থান / এলেকা',
        affectedLabel: 'আক্ৰান্ত লোকৰ সংখ্যা',
        needsLabel: 'জৰুৰী প্ৰয়োজনীয় সামগ্ৰী',
        detailsLabel: 'পৰিস্থিতিৰ বিৱৰণ',
        photoLabel: 'স্থলভাগৰ ফটো প্ৰমাণ',
        takePhoto: 'ফটো তোলক',
        uploadFile: 'ফাইল আপলোড',
        submit: 'দাখিল আৰু সত্যাপন কৰক',
    },
};

export default function ReportModal({ coords, lang = 'en', onClose, onCreated }) {
    const t = LABELS[lang] || LABELS.en;
    const [title, setTitle] = useState('');
    const [category, setCategory] = useState('river_overflow');
    const [description, setDescription] = useState('');
    const [addressText, setAddressText] = useState('');
    const [estimatedAffectedCount, setEstimatedAffectedCount] = useState(15);
    const [requestedNeeds, setRequestedNeeds] = useState([
        'Safe Drinking Water',
        'Dry Rations & Food',
        'Medical & ORS Kit',
    ]);
    const [image, setImage] = useState(null);
    const [previewUrl, setPreviewUrl] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!image) {
            setPreviewUrl('');
            return;
        }
        const objectUrl = URL.createObjectURL(image);
        setPreviewUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [image]);

    const toggleNeed = (need) => {
        setRequestedNeeds((prev) =>
            prev.includes(need) ? prev.filter((n) => n !== need) : [...prev, need]
        );
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!image) return setError('Please capture or attach a photo proof.');
        if (!coords) return setError('Tap on the map or use GPS first to drop a pin.');

        setLoading(true);
        setError('');

        const preparedImage = await compressIncidentImage(image);
        const safeAffectedCount = Math.max(1, parseInt(estimatedAffectedCount, 10) || 10);
        const finalNeeds =
            requestedNeeds.length > 0
                ? requestedNeeds
                : ['Safe Drinking Water', 'Dry Rations & Food'];

        const payload = {
            title,
            category,
            description,
            addressText,
            estimatedAffectedCount: safeAffectedCount,
            requestedNeeds: finalNeeds,
            longitude: coords.lng,
            latitude: coords.lat,
            fileBlob: preparedImage,
            fileName: preparedImage.name,
        };

        try {
            if (!navigator.onLine) {
                await enqueueIncident(payload);
                onCreated({ queuedOffline: true });
                onClose();
                return;
            }

            const formData = new FormData();
            formData.append('title', title);
            formData.append('category', category);
            formData.append('description', description);
            formData.append('addressText', addressText);
            formData.append('estimatedAffectedCount', String(safeAffectedCount));
            formData.append('requestedNeeds', JSON.stringify(finalNeeds));
            formData.append('longitude', coords.lng);
            formData.append('latitude', coords.lat);
            formData.append('image', preparedImage, preparedImage.name);

            const { data } = await api.post('/incidents', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            onCreated(data);
            onClose();
        } catch (err) {
            if (!err.response) {
                try {
                    await enqueueIncident(payload);
                    onCreated({ queuedOffline: true });
                    onClose();
                    return;
                } catch {
                    setError('Failed to save report offline.');
                }
            } else {
                setError(err.response?.data?.message || 'Failed to submit report');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[1300] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-slate-900 border-t sm:border border-slate-700 rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto p-4 sm:p-5 text-slate-100 shadow-2xl">
                <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

                <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3.5">
                    <h2 className="text-base sm:text-lg font-bold">{t.modalTitle}</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex items-center gap-2 text-xs bg-slate-800/80 border border-slate-700/70 text-amber-300 px-3 py-2 rounded-xl mb-3.5">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                        GPS Pin: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                    </span>
                </div>

                {error && (
                    <div className="bg-red-950/80 border border-red-700 text-red-200 text-xs p-2.5 rounded-xl mb-3">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3.5 text-base sm:text-sm">
                    <div>
                        <label className="block text-slate-400 text-xs font-medium mb-1">
                            {t.photoLabel}
                        </label>

                        {previewUrl ? (
                            <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
                                <img
                                    src={previewUrl}
                                    alt="Selected flood proof"
                                    className="w-full h-36 object-cover"
                                />
                                <label className="absolute bottom-2 right-2 flex items-center gap-1.5 bg-slate-900/90 hover:bg-slate-800 border border-slate-600 text-xs font-semibold px-2.5 py-1.5 rounded-lg cursor-pointer shadow-lg">
                                    <ImagePlus className="w-3.5 h-3.5 text-sky-400" />
                                    Change Photo
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => {
                                            if (e.target.files?.[0]) setImage(e.target.files[0]);
                                        }}
                                    />
                                </label>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2.5">
                                <label className="flex items-center justify-center gap-1.5 border border-dashed border-slate-600 rounded-xl p-3 cursor-pointer hover:border-sky-400 active:bg-slate-800/70 bg-slate-800/40 transition">
                                    <Camera className="w-4 h-4 text-sky-400 shrink-0" />
                                    <span className="text-xs font-medium text-slate-200">
                                        {t.takePhoto}
                                    </span>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        capture="environment"
                                        className="hidden"
                                        onChange={(e) => {
                                            if (e.target.files?.[0]) setImage(e.target.files[0]);
                                        }}
                                    />
                                </label>

                                <label className="flex items-center justify-center gap-1.5 border border-dashed border-slate-600 rounded-xl p-3 cursor-pointer hover:border-emerald-400 active:bg-slate-800/70 bg-slate-800/40 transition">
                                    <ImagePlus className="w-4 h-4 text-emerald-400 shrink-0" />
                                    <span className="text-xs font-medium text-slate-200">
                                        {t.uploadFile}
                                    </span>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(e) => {
                                            if (e.target.files?.[0]) setImage(e.target.files[0]);
                                        }}
                                    />
                                </label>
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-slate-400 text-xs font-medium mb-1">
                            {t.titleLabel}
                        </label>
                        <input
                            type="text"
                            required
                            placeholder="e.g., Brahmaputra overflow near Fancy Bazar"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-sm focus:outline-none focus:border-sky-500"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label className="block text-slate-400 text-xs font-medium mb-1">
                                {t.categoryLabel}
                            </label>
                            <select
                                value={category}
                                onChange={(e) => setCategory(e.target.value)}
                                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-sm focus:outline-none focus:border-sky-500"
                            >
                                {FLOOD_CATEGORIES.map((cat) => (
                                    <option key={cat.value} value={cat.value}>
                                        {lang === 'as' ? cat.as : cat.en}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-slate-400 text-xs font-medium mb-1">
                                {t.landmarkLabel}
                            </label>
                            <input
                                type="text"
                                placeholder="e.g., Uzan Bazar"
                                value={addressText}
                                onChange={(e) => setAddressText(e.target.value)}
                                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-sm focus:outline-none focus:border-sky-500"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 items-center">
                        <div>
                            <label className="block text-slate-400 text-xs font-medium mb-1">
                                {t.affectedLabel}
                            </label>
                            <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={10000}
                                required
                                value={estimatedAffectedCount}
                                onChange={(e) => setEstimatedAffectedCount(e.target.value)}
                                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-sm focus:outline-none focus:border-sky-500"
                            />
                        </div>
                        <div className="text-[11px] text-slate-400 leading-snug pt-4">
                            Used to prioritize boats, rations &amp; SLA reach.
                        </div>
                    </div>

                    <div>
                        <label className="block text-slate-400 text-xs font-medium mb-1.5">
                            {t.needsLabel}
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {COMMON_FLOOD_NEEDS.map((need) => {
                                const selected = requestedNeeds.includes(need);
                                return (
                                    <button
                                        key={need}
                                        type="button"
                                        onClick={() => toggleNeed(need)}
                                        className={`text-xs px-2.5 py-1.5 rounded-lg border transition ${selected
                                            ? 'bg-sky-700/40 border-sky-500 text-sky-200 font-medium'
                                            : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-slate-200'
                                            }`}
                                    >
                                        {selected ? '✓ ' : '+ '}
                                        {need}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <label className="block text-slate-400 text-xs font-medium mb-1">
                            {t.detailsLabel}
                        </label>
                        <textarea
                            rows={2}
                            required
                            placeholder="Describe water level, stranded people, or blocked routes..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm focus:outline-none focus:border-sky-500"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-sky-600 hover:bg-sky-500 active:bg-sky-700 disabled:opacity-50 text-white font-semibold py-3 sm:py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-sky-950/60 transition"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Compressing &amp; Verifying...
                            </>
                        ) : (
                            t.submit
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}