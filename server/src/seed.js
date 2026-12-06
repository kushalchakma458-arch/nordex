import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import connectDB from './config/db.js';
import User from './models/User.js';
import HazardZone from './models/HazardZone.js';

dotenv.config();

const seedDatabase = async () => {
    await connectDB();

    await HazardZone.deleteMany({});
    await User.deleteMany({});

    const salt = await bcrypt.genSalt(10);
    const password = await bcrypt.hash('password123', salt);

    await User.insertMany([
        {
            name: 'Kushal Chakma',
            email: 'citizen@nordex.in',
            password,
            role: 'citizen',
        },
        {
            name: 'ASDMA Rescue Unit',
            email: 'ngo@nordex.in',
            password,
            role: 'ngo',
            organization: 'Assam State Disaster Management Authority',
        },
    ]);

    await HazardZone.insertMany([
        {
            district: 'Kamrup Metro (Brahmaputra Riverfront - Guwahati)',
            riskLevel: 'critical',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [91.725, 26.175],
                        [91.775, 26.175],
                        [91.775, 26.205],
                        [91.725, 26.205],
                        [91.725, 26.175],
                    ],
                ],
            },
        },
        {
            district: 'Dhemaji Floodplain Zone',
            riskLevel: 'high',
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [94.52, 27.45],
                        [94.62, 27.45],
                        [94.62, 27.52],
                        [94.52, 27.52],
                        [94.52, 27.45],
                    ],
                ],
            },
        },
    ]);

    console.log('Assam Flood Hazard Zones & Demo Users Seeded Successfully!');
    process.exit(0);
};

seedDatabase();