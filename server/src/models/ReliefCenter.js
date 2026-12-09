import mongoose from 'mongoose';

const reliefCenterSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        district: { type: String, default: 'Kamrup Metro' },
        address: { type: String, required: true },
        contactPhone: { type: String, default: '+91-361-2237219' },
        location: {
            type: {
                type: String,
                enum: ['Point'],
                default: 'Point',
                required: true,
            },
            coordinates: {
                type: [Number], // [longitude, latitude]
                required: true,
            },
        },
        inventory: {
            rescueBoats: { type: Number, default: 4 },
            medicalKits: { type: Number, default: 50 },
            rationPacks: { type: Number, default: 200 },
            waterLiters: { type: Number, default: 1000 },
        },
        isActive: { type: Boolean, default: true },
    },
    { timestamps: true }
);

reliefCenterSchema.index({ location: '2dsphere' });

export default mongoose.model('ReliefCenter', reliefCenterSchema);