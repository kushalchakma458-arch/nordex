import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true },
        password: { type: String, required: true, minlength: 6 },
        role: {
            type: String,
            enum: ['citizen', 'ngo', 'admin'],
            default: 'citizen',
        },
        organization: { type: String, default: '' }, // e.g., "ASDMA", "Red Cross Assam"
    },
    { timestamps: true }
);

export default mongoose.model('User', userSchema);