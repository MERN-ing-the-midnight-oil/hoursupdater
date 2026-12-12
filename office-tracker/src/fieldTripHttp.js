import express from 'express';
import { cachingFetch, previewFieldTrip, quoteFieldTrip } from './fieldTripRoutes.js';
import {
  BUS_YARD,
  DEFAULT_CLOCK_IN_LEAD_MINUTES,
  DEFAULT_LOAD_MINUTES,
  DEFAULT_POST_TRIP_MINUTES,
  DEFAULT_ROUND_CLOCK_IN,
  DEFAULT_ROUND_CLOCK_OUT,
  DEFAULT_UNLOAD_MINUTES,
  fieldTripSchools,
  readFieldTripInput,
  readFlowInput,
} from './fieldTripTicket.js';

export function registerFieldTrip(app, { pagePath }) {
  app.get(['/field-trip', '/field-trip/'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(pagePath);
  });

  app.get('/api/field-trip-ticket/schools', (_req, res) => {
    res.json({
      yard: BUS_YARD,
      schools: fieldTripSchools(),
      defaults: {
        clockInLeadMinutes: DEFAULT_CLOCK_IN_LEAD_MINUTES,
        loadMinutes: DEFAULT_LOAD_MINUTES,
        unloadMinutes: DEFAULT_UNLOAD_MINUTES,
        postTripMinutes: DEFAULT_POST_TRIP_MINUTES,
        roundClockIn: DEFAULT_ROUND_CLOCK_IN,
        roundClockOut: DEFAULT_ROUND_CLOCK_OUT,
      },
    });
  });

  app.post('/api/field-trip-preview', express.json({ limit: '32kb' }), async (req, res) => {
    try {
      const input = readFlowInput(req.body);
      const preview = await previewFieldTrip(input, {
        apiKey: process.env.GOOGLE_MAPS_API_KEY || '',
        fetchImpl: cachingFetch(fetch),
      });
      res.json(preview);
    } catch (error) {
      const status = Number(error.status) || 500;
      res.status(status).json({ error: error.message || 'Could not check that drive.' });
    }
  });

  app.post('/api/field-trip-ticket', express.json({ limit: '32kb' }), async (req, res) => {
    try {
      const input = readFieldTripInput(req.body);
      const ticket = await quoteFieldTrip(input, { apiKey: process.env.GOOGLE_MAPS_API_KEY || '' });
      res.json(ticket);
    } catch (error) {
      const status = Number(error.status) || 500;
      res.status(status).json({ error: error.message || 'Could not build that field trip ticket.' });
    }
  });
}
