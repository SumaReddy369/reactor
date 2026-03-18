require('dotenv').config();
const express = require('express');
const path = require('path');
const Groq = require('groq-sdk');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname)));

// Parse GitHub PR URL into owner, repo, pull_number
function parsePRUrl(url) {
  const match = url.match(/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/i);
  return match ? { owner: match[1], repo: match[2], pullNumber: match[3] } : null;
}

// Demo fallback when GitHub API fails (rate limit, network, etc.)
function getDemoPRData(url) {
  const match = url.match(/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/i);
  const repo = match ? `${match[1]}/${match[2]}#${match[3]}` : 'unknown';
  return {
    title: `[Demo] PR from ${repo} — API temporarily unavailable`,
    body: 'GitHub API rate limit or network issue. Showing demo mode so you can still see the verdict flow.',
    state: 'open',
    html_url: url,
    user: 'demo',
    created_at: new Date().toISOString(),
    comments: [{ user: 'reviewer1', body: 'Consider adding error handling here.', created_at: new Date().toISOString() }],
    reviewComments: [{ user: 'reviewer1', body: 'This could be simplified. LGTM otherwise.', path: 'src/index.js', line: 42, created_at: new Date().toISOString() }],
    _demo: true
  };
}

// Fetch PR data from GitHub API
async function fetchPRData(owner, repo, pullNumber) {
  const base = 'https://api.github.com';
  const headers = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'PR-Reactor-Hackathon'
  };
  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  let prRes, commentsRes, reviewCommentsRes;
  try {
    [prRes, commentsRes, reviewCommentsRes] = await Promise.all([
      fetch(`${base}/repos/${owner}/${repo}/pulls/${pullNumber}`, { headers }),
      fetch(`${base}/repos/${owner}/${repo}/issues/${pullNumber}/comments`, { headers }),
      fetch(`${base}/repos/${owner}/${repo}/pulls/${pullNumber}/comments`, { headers })
    ]);
  } catch (err) {
    throw new Error('Network error. Check your connection or add GITHUB_TOKEN to .env');
  }

  if (!prRes.ok) {
    const err = await prRes.json().catch(() => ({}));
    const msg = err.message || `GitHub API error: ${prRes.status}`;
    if (prRes.status === 403 && msg.includes('rate limit')) {
      throw new Error('GitHub rate limit. Add GITHUB_TOKEN to .env for 5000 req/hr.');
    }
    throw new Error(msg);
  }

  const pr = await prRes.json();
  const comments = await commentsRes.ok ? commentsRes.json() : [];
  const reviewComments = await reviewCommentsRes.ok ? reviewCommentsRes.json() : [];

  return {
    title: pr.title,
    body: pr.body || '',
    state: pr.state,
    html_url: pr.html_url,
    user: pr.user?.login,
    created_at: pr.created_at,
    comments: comments.map(c => ({
      user: c.user?.login,
      body: c.body,
      created_at: c.created_at
    })),
    reviewComments: reviewComments.map(c => ({
      user: c.user?.login,
      body: c.body,
      path: c.path,
      line: c.line,
      created_at: c.created_at
    }))
  };
}

// Build AI prompt and get verdict
async function runAIAnalysis(prData, selfTestimony) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return {
      verdict: 'PAUSE',
      verdictRationale: 'AI analysis unavailable: GROQ_API_KEY not configured. Add your key to .env to enable full analysis.',
      biasHunter: { verdict: 'N/A', summary: 'Configure GROQ_API_KEY for analysis.' },
      fairnessJudge: { verdict: 'N/A', summary: 'Configure GROQ_API_KEY for analysis.' },
      evidenceAnalyst: { verdict: 'N/A', summary: 'Configure GROQ_API_KEY for analysis.' }
    };
  }

  const groq = new Groq({ apiKey });

  const prompt = `You are ReviewSense AI. Evaluate the CODE REVIEWER's judgement — NOT the code itself.

## PR Context
Title: ${prData.title}
Description: ${prData.body ? prData.body.slice(0, 1500) : '(none)'}

## Review Comments (what the reviewer wrote)
${prData.reviewComments.length ? prData.reviewComments.map(c => `- **${c.user}** (${c.path}): ${c.body}`).join('\n') : '(none)'}

## Issue Comments
${prData.comments.length ? prData.comments.map(c => `- **${c.user}**: ${c.body}`).join('\n') : '(none)'}

## Reviewer's Self-Assessment
${JSON.stringify(selfTestimony || {}, null, 2)}

---

Evaluate the REVIEWER's judgement using three lenses:

1. **Bias Hunter**: Does the review show confirmation bias, anchoring, or blind spots?
2. **Fairness Judge**: Is the feedback consistent, rigorous, and objective?
3. **Evidence Analyst**: Does the verdict link to evidence in the code, or gut feeling?

Return a JSON object with this exact structure (no markdown, no extra text):
{
  "verdict": "VETO" | "PAUSE" | "CLEAR",
  "verdictRationale": "2-3 sentence explanation of the overall verdict",
  "biasHunter": { "verdict": "VETO"|"PAUSE"|"CLEAR", "summary": "1-2 sentences" },
  "fairnessJudge": { "verdict": "VETO"|"PAUSE"|"CLEAR", "summary": "1-2 sentences" },
  "evidenceAnalyst": { "verdict": "VETO"|"PAUSE"|"CLEAR", "summary": "1-2 sentences" }
}

VETO = serious flaws in reviewer judgement; PAUSE = room for improvement; CLEAR = solid, evidence-based review.`;

  try {
    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3
    });

    const text = completion.choices[0]?.message?.content || '{}';
    const clean = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);
    return parsed;
  } catch (err) {
    console.error('Groq API error:', err.message);
    return {
      verdict: 'PAUSE',
      verdictRationale: `Analysis failed: ${err.message}`,
      biasHunter: { verdict: 'N/A', summary: 'Error.' },
      fairnessJudge: { verdict: 'N/A', summary: 'Error.' },
      evidenceAnalyst: { verdict: 'N/A', summary: 'Error.' }
    };
  }
}

// Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/analyse', (req, res) => {
  res.sendFile(path.join(__dirname, 'analyse.html'));
});

app.post('/api/fetch-pr', async (req, res) => {
  try {
    const { url, useDemo } = req.body;
    if (!url) return res.status(400).json({ error: 'Missing URL' });

    const parsed = parsePRUrl(url);
    if (!parsed) return res.status(400).json({ error: 'Invalid GitHub PR URL' });

    if (useDemo) {
      const prData = getDemoPRData(url);
      return res.json({ pr: prData, url, demo: true });
    }

    try {
      const prData = await fetchPRData(parsed.owner, parsed.repo, parsed.pullNumber);
      res.json({ pr: prData, url });
    } catch (fetchErr) {
      console.error('Fetch PR error:', fetchErr);
      res.json({
        pr: getDemoPRData(url),
        url,
        demo: true,
        fetchError: fetchErr.message
      });
    }
  } catch (err) {
    console.error('Fetch PR error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch PR' });
  }
});

app.post('/api/analyse', async (req, res) => {
  try {
    const { url, prData, selfTestimony } = req.body;
    if (!url) return res.status(400).json({ error: 'Missing URL' });

    let data = prData;
    if (!data) {
      const parsed = parsePRUrl(url);
      if (!parsed) return res.status(400).json({ error: 'Invalid GitHub PR URL' });
      data = await fetchPRData(parsed.owner, parsed.repo, parsed.pullNumber);
    }

    const verdict = await runAIAnalysis(data, selfTestimony);
    res.json({ verdict, pr: data, url });
  } catch (err) {
    console.error('Analyse error:', err);
    res.status(500).json({ error: err.message || 'Analysis failed' });
  }
});

// Export for Vercel serverless
if (process.env.VERCEL) {
  module.exports = app;
} else {
  app.listen(PORT, () => {
    console.log(`\nPR Reactor running at http://localhost:${PORT}`);
    if (!process.env.GROQ_API_KEY) {
      console.log('⚠️  No GROQ_API_KEY — add to .env for full AI analysis.');
    }
    if (!process.env.GITHUB_TOKEN) {
      console.log('⚠️  No GITHUB_TOKEN — 60 req/hr limit. Add to .env for 5000/hr.');
    }
    console.log('');
  });
}
