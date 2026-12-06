export async function compressIncidentImage(file, { maxDimension = 1280, quality = 0.78, skipUnderBytes = 350 * 1024 } = {}) {
    if (!file || !file.type.startsWith('image/')) {
        return file;
    }

    // Keep small files (like test screenshots or already-compact images) untouched
    if (file.size <= skipUnderBytes) {
        return file;
    }

    return new Promise((resolve) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);

        img.onload = () => {
            URL.revokeObjectURL(objectUrl);

            let { width, height } = img;
            if (width > maxDimension || height > maxDimension) {
                if (width >= height) {
                    height = Math.round((height * maxDimension) / width);
                    width = maxDimension;
                } else {
                    width = Math.round((width * maxDimension) / height);
                    height = maxDimension;
                }
            }

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext('2d');
            if (!ctx) {
                resolve(file);
                return;
            }

            ctx.drawImage(img, 0, 0, width, height);

            const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
            const outputQuality = outputType === 'image/jpeg' ? quality : undefined;

            canvas.toBlob(
                (blob) => {
                    if (!blob || blob.size >= file.size) {
                        resolve(file);
                        return;
                    }
                    const ext = outputType === 'image/png' ? '.png' : '.jpg';
                    const baseName = file.name.replace(/\.[^/.]+$/, '');
                    const compressedFile = new File([blob], `${baseName}${ext}`, {
                        type: outputType,
                        lastModified: Date.now(),
                    });
                    resolve(compressedFile);
                },
                outputType,
                outputQuality
            );
        };

        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(file);
        };

        img.src = objectUrl;
    });
}