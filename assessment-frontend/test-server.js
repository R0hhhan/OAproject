const express = require('express');
const cors = require('cors');
const app = express();
const PORT = 3000;

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'], // Allow Vite dev server and localhost
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
}));

app.use(express.json());

// Test endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Server is running!',
    timestamp: new Date().toISOString(),
    endpoints: ['GET /', 'POST /submit', 'POST /run']
  });
});

// Submit endpoint
app.post('/submit', (req, res) => {
  console.log('📥 SUBMIT REQUEST RECEIVED:');
  console.log('Body:', JSON.stringify(req.body, null, 2));
  console.log('Headers:', req.headers);

  const { questionId, language, code, submissionType } = req.body;

  // Mock response
  res.json({
    success: true,
    message: `Code submitted successfully for Question ${questionId}`,
    submissionId: Date.now().toString(),
    language: language,
    submissionType: submissionType,
    codeLength: code ? code.length : 0,
    timestamp: new Date().toISOString()
  });
});

// Run endpoint
app.post('/run', (req, res) => {
  console.log('🚀 RUN REQUEST RECEIVED:');
  console.log('Body:', JSON.stringify(req.body, null, 2));
  console.log('Headers:', req.headers);

  const { questionId, language, code, customInput } = req.body;

  // Mock execution response
  const mockOutput = `
=== MOCK EXECUTION RESULT ===
Question ID: ${questionId}
Language: ${language}
Input: ${Array.isArray(customInput) ? customInput.join(' ') : customInput}
Code Length: ${code ? code.length : 0} characters

[This is a simulated execution result]
Your code would run here with the provided input...
=== END RESULT ===
  `.trim();

  res.json({
    success: true,
    output: mockOutput,
    executionTime: '0.5s',
    timestamp: new Date().toISOString()
  });
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    error: err.message
  });
});

// 404 handler
app.use('*', (req, res) => {
  console.log(`❌ 404 - ${req.method} ${req.originalUrl}`);
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} not found`,
    availableEndpoints: ['GET /', 'POST /submit', 'POST /run']
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Mock Server running on http://localhost:${PORT}`);
  console.log('📋 Available endpoints:');
  console.log('  GET  /          - Server status');
  console.log('  POST /submit    - Submit code');
  console.log('  POST /run       - Run code');
  console.log('\n🔧 CORS enabled for: http://localhost:5173');
  console.log('📊 Check server logs for incoming requests');
});
