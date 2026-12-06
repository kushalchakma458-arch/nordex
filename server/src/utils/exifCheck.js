import exifr from 'exifr';

export async function inspectImageExif(buffer) {
    try {
        const meta = await exifr.parse(buffer, {
            pick: ['DateTimeOriginal', 'CreateDate', 'Make', 'Model', 'latitude', 'longitude'],
            gps: true,
        });

        if (!meta) {
            return {
                hasExif: false,
                isStalePhoto: false,
                cameraInfo: null,
                note: 'No EXIF metadata found (image may be a screenshot, edited file, or stripped metadata).',
            };
        }

        const captureDateRaw = meta.DateTimeOriginal || meta.CreateDate;
        const captureDate = captureDateRaw ? new Date(captureDateRaw) : null;
        const validDate = captureDate && !Number.isNaN(captureDate.getTime());

        const ageDays = validDate
            ? (Date.now() - captureDate.getTime()) / (1000 * 60 * 60 * 24)
            : null;

        const isStalePhoto = ageDays !== null && ageDays > 7;
        const cameraInfo = [meta.Make, meta.Model].filter(Boolean).join(' ') || null;

        let note = 'EXIF metadata inspected.';
        if (isStalePhoto) {
            note = `EXIF timestamp is ${Math.floor(ageDays)} days old (${captureDate.toISOString().slice(0, 10)}); verify if this is an archival/older photo rather than a live incident.`;
        } else if (validDate) {
            note = `Recent EXIF capture timestamp detected (${captureDate.toISOString().slice(0, 19)}Z).`;
        }

        return {
            hasExif: true,
            isStalePhoto,
            cameraInfo,
            note,
        };
    } catch {
        return {
            hasExif: false,
            isStalePhoto: false,
            cameraInfo: null,
            note: 'Unable to parse EXIF tags for this image format.',
        };
    }
}