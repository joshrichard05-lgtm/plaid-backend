import express from 'express';
import fetch from 'node-fetch';
import bodyParser from 'body-parser';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
dotenv.config();

const app = express();
app.use(helmet());
app.use(bodyParser.json());
app.use(cors({
  origin: '*' // allow all for testing; restrict later
}));

// Load environment variables
const PLAID_CLIENT_ID = process.env.PLAID_CLIENT_ID;
const PLAID_SECRET = process.env.PLAID_SECRET;
const PLAID_ENV = process.env.PLAID_ENV || 'development';
const PLAID_BASE = `https://${PLAID_ENV}.plaid.com`;

// TEMP storage for access tokens (replace with DB later)
const ACCESS_TOKENS = {};

app.get('/', (req, res) => res.send('Plaid backend is running 🟢'));

// === 1️⃣ Create Link Token ===
app.post('/create_link_token', async (req, res) => {
  try {
    const payload = {
      client_id: PLAID_CLIENT_ID,
      secret: PLAID_SECRET,
      client_name: 'Finance Command Center',
      user: { client_user_id: 'user_' + Date.now() },
      products: ['transactions'],
      country_codes: ['US'],
      language: 'en'
    };

    const r = await fetch(`${PLAID_BASE}/link/token/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await r.json();

    if (!r.ok) {
      console.error('Plaid error creating link token:', data);
      return res.status(400).json(data);
    }

    res.json(data);
  } catch (error) {
    console.error('Error in /create_link_token', error);
    res.status(500).json({ error: error.message });
  }
});

// === 2️⃣ Exchange Public Token ===
app.post('/exchange_public_token', async (req, res) => {
  try {
    const { public_token } = req.body;
    if (!public_token) return res.status(400).json({ error: 'Missing public_token' });

    const r = await fetch(`${PLAID_BASE}/item/public_token/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: PLAID_CLIENT_ID,
        secret: PLAID_SECRET,
        public_token
      })
    });
    const data = await r.json();

    if (!r.ok) {
      console.error('Plaid exchange error:', data);
      return res.status(400).json(data);
    }

    const { access_token, item_id } = data;
    ACCESS_TOKENS[item_id] = access_token;

    console.log(`✅ Access token stored for item: ${item_id}`);
    res.json({ item_id });
  } catch (error) {
    console.error('Error in /exchange_public_token', error);
    res.status(500).json({ error: error.message });
  }
});

// === 3️⃣ Get Transactions ===
app.post('/transactions', async (req, res) => {
  try {
    const { item_id, start_date, end_date } = req.body;
    const access_token = ACCESS_TOKENS[item_id];
    if (!access_token) return res.status(404).json({ error: 'Access token not found for this item_id' });

    const payload = {
      client_id: PLAID_CLIENT_ID,
      secret: PLAID_SECRET,
      access_token,
      start_date: start_date || new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
      end_date: end_date || new Date().toISOString().split('T')[0],
      options: { count: 500 }
    };

    const r = await fetch(`${PLAID_BASE}/transactions/get`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await r.json();

    if (!r.ok) {
      console.error('Plaid transactions error:', data);
      return res.status(400).json(data);
    }

    res.json(data);
  } catch (error) {
    console.error('Error in /transactions', error);
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Plaid backend running on port ${PORT} (${PLAID_ENV})`));