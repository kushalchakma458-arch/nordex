import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import connectDB from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import incidentRoutes from './routes/incident.routes.js';

dotenv.config();
connectDB();

const app = express();
const server = http.createServer(app);

// Real-time WebSocket Gateway
const io = new Server(server, {
    cors: {
        origin: '*', // We will restrict this to our Vite frontend URL later
        methods: ['GET', 'POST', 'PATCH'],
    },
});

// Attach io instance to every request so controllers can emit live events
app.use((req, res, next) => {
    req.io = io;
    next();
});

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
app.use('/api/auth', authRoutes);
app.use('/api/incidents', incidentRoutes);

app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', system: 'Nordex Disaster Intelligence API' });
});

io.on('connection', (socket) => {
    console.log(`Client connected to Nordex Live Gateway: ${socket.id}`);
    socket.on('disconnect', () => {
        console.log(`Client disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`Nordex Server running on port ${PORT}`);
});