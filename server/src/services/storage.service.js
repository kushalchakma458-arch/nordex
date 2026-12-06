import ImageKit from 'imagekit';

export const uploadToImageKit = async (fileBuffer, originalName) => {
    const imagekit = new ImageKit({
        publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
        privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
        urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT,
    });

    const response = await imagekit.upload({
        file: fileBuffer,
        fileName: `nordex_${Date.now()}_${originalName}`,
        folder: '/nordex-incidents',
    });

    return {
        url: response.url,
        fileId: response.fileId,
    };
};