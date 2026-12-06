import mongoose from 'mongoose';

const hazardZoneSchema = new mongoose.Schema({
    district: { type: String, required: true }, // e.g., "Kamrup Metro", "Dhemaji", "Barpeta"
    riskLevel: {
        type: String,
        enum: ['low', 'moderate', 'high', 'critical'],
        default: 'high',
    },
    geometry: {
        type: {
            type: String,
            enum: ['Polygon'],
            required: true,
        },
        coordinates: {
            type: [[[Number]]], // Triple nested array required by GeoJSON Polygon
            required: true,
        },
    },
});

hazardZoneSchema.index({ geometry: '2dsphere' });

export default mongoose.model('HazardZone', hazardZoneSchema);