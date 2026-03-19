require('dotenv').config();             // tries .env
require('dotenv').config({ path: 'key.env' }); // fallback to key.env

if (!process.env.ANTHROPIC_API_KEY) {
  console.error('FATAL: ANTHROPIC_API_KEY is not set. Create a .env file with ANTHROPIC_API_KEY=your-key');
  process.exit(1);
}

const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');

const app = express();
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const EMAIL_REGEX = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9\-]+(\.[a-zA-Z0-9\-]+)*\.[a-zA-Z]{1,}$/;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function buildPrompt(email) {
  return `You are an email validation assistant. Evaluate whether the following email address is realistic and valid for actual use — not just syntactically correct.

Email to evaluate: "${email}"

Check the following:
1. Is the TLD (the part after the last dot) a real, registered top-level domain? Examples of valid TLDs: .com, .org, .net, .in, .io, .co, .uk, .edu, .gov, .au, .ca, .de, .fr, .jp, .us, .eu, .nz, .sg, .me, .dev, .app, .ai. Examples of invalid TLDs: .v, .abc123, .xyz999, .fake, .invalid, single-letter TLDs that are not assigned ccTLDs.
2. Does the domain part (between @ and the last dot) look like a plausible real domain? (e.g., gmail, outlook, yahoo, hotmail, company names are plausible; random gibberish strings are suspicious)
3. Is the local part (before @) plausible for a real person or organization?

Respond with ONLY a JSON object — no explanation outside the JSON, no markdown, no code fences:
{"valid": true/false, "reason": "one concise sentence explaining your decision"}

Examples:
- vishal@gmail.com → {"valid": true, "reason": "Standard email with a well-known domain and valid TLD."}
- vishal@gmail.v → {"valid": false, "reason": ".v is not a registered top-level domain."}
- test@test.test → {"valid": false, "reason": ".test is not a real registered TLD and the domain is not a real service."}
- user@company.io → {"valid": true, "reason": ".io is a valid registered TLD commonly used by tech companies."}
- hello@amex.com → {"valid": true, "reason": "Well-formed email with a known corporate domain and valid TLD."}`;
}

app.post('/validate-email', async (req, res) => {
  const { email } = req.body;

  if (!email || typeof email !== 'string' || email.trim() === '') {
    return res.status(400).json({ error: 'email field is required' });
  }

  const trimmedEmail = email.trim();

  // Fast-fail regex pre-check before burning an API call
  if (!EMAIL_REGEX.test(trimmedEmail)) {
    return res.json({ valid: false, reason: 'Email format is invalid — check the structure (e.g., name@domain.com).' });
  }

  try {
    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 150,
      messages: [{ role: 'user', content: buildPrompt(trimmedEmail) }]
    });

    const text = response.content[0].text.trim();
    const parsed = JSON.parse(text);

    if (typeof parsed.valid !== 'boolean' || typeof parsed.reason !== 'string') {
      throw new Error('Unexpected response structure from Claude');
    }

    return res.json({ valid: parsed.valid, reason: parsed.reason });

  } catch (err) {
    if (err instanceof SyntaxError) {
      console.error('Claude returned non-JSON response:', err.message);
      return res.status(502).json({ error: 'Validation service returned an unexpected response.' });
    }
    console.error('Validation error:', err.message);
    return res.status(502).json({ error: 'Validation service unavailable. Please try again.' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
