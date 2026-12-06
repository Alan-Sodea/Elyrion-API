import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import contactsRouter from './features/contacts/contacts.router';
import { errorHandler } from './middleware/error.middleware';

const app: Application = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/health', (_req, res) => res.status(200).json({ status: 'ok' }));

// Feature routes
app.use('/api/v1/contacts', contactsRouter);

// Global error handler (must be last)
app.use(errorHandler);

export default app;