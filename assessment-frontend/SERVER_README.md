# Test Server Setup

This document explains how to set up and use the test server for debugging network connection issues.

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the Test Server
```bash
npm run server
```

### 3. Start the Frontend (in another terminal)
```bash
npm run dev
```

### 4. Test the Connection
1. Open your browser to `http://localhost:5173`
2. Click the "🧪 Test Server" button
3. Try submitting or running code

## 📊 Server Endpoints

### GET /
- **Purpose**: Test server connectivity
- **Response**: Server status and available endpoints

### POST /submit
- **Purpose**: Submit code for evaluation
- **Request Body**:
```json
{
  "questionId": 1,
  "language": "cpp",
  "code": "your code here",
  "submissionType": "submit",
  "timestamp": "2024-01-01T12:00:00.000Z"
}
```
- **Response**:
```json
{
  "success": true,
  "message": "Code submitted successfully for Question 1",
  "submissionId": "1704115200000",
  "language": "cpp",
  "submissionType": "submit",
  "codeLength": 100,
  "timestamp": "2024-01-01T12:00:00.000Z"
}
```

### POST /run
- **Purpose**: Execute code with test cases
- **Request Body**:
```json
{
  "questionId": 1,
  "language": "python",
  "code": "your code here",
  "submissionType": "run",
  "customInput": [1, 2, 3],
  "timestamp": "2024-01-01T12:00:00.000Z"
}
```
- **Response**:
```json
{
  "success": true,
  "output": "Mock execution result...",
  "executionTime": "0.5s",
  "timestamp": "2024-01-01T12:00:00.000Z"
}
```

## 🔧 Debugging Steps

### If you still get "Failed to fetch":

1. **Check if server is running:**
   ```bash
   curl http://localhost:3000/
   ```

2. **Check server logs:**
   - The test server logs all incoming requests
   - Look for error messages in the terminal

3. **Check browser console:**
   - Open DevTools (F12)
   - Go to Console tab
   - Look for detailed error messages

4. **Check network tab:**
   - Open DevTools → Network tab
   - Try submitting code
   - Look for failed requests

## 🛠️ Troubleshooting

### CORS Issues
The test server is configured with CORS to allow requests from:
- `http://localhost:5173` (Vite dev server)
- `http://localhost:3000` (Localhost)

If you need to allow other origins, edit the CORS configuration in `test-server.js`.

### Port Conflicts
If port 3000 is already in use:
1. Stop the conflicting service
2. Or modify the port in `test-server.js`

### Firewall Issues
If you can't connect from the browser:
1. Check if firewall is blocking port 3000
2. Try accessing `http://localhost:3000/` directly in the browser

## 🔄 Using with Your Real Server

Once your real server is working, you can:

1. **Stop the test server:** `Ctrl+C`
2. **Start your real server** on port 3000
3. **Make sure it implements** the same endpoints: `/submit` and `/run`
4. **Ensure CORS is configured** to allow your frontend origin

## 📞 Need Help?

If you're still having issues:

1. Check the browser console for detailed error messages
2. Look at the server terminal for incoming request logs
3. Try the manual curl commands above
4. Verify your real server matches the API specification
