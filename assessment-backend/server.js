const express = require("express");
const redis = require("redis");
const bodyParser = require("body-parser");
const { v4: uuidv4 } = require("uuid");

const app = express();

app.use(bodyParser.json({ limit: '10mb' }));
const cors = require('cors');
app.use(cors({
  origin: 'http://localhost:5173', // Your Vite dev server
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
}));
// Job status constants
const JOB_STATUS = {
    PENDING: 'pending',
    PROCESSING: 'processing', 
    COMPLETED: 'completed',
    FAILED: 'failed'
};

// Redis configuration
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const JOB_QUEUE_KEY = 'code_execution_jobs';
const JOB_RESULTS_PREFIX = 'job_result:';
const JOB_STATUS_PREFIX = 'job_status:';

// Redis clients
let redisClient;
let redisPublisher;

// Initialize Redis connections
async function initRedis() {
    try {
        // Main Redis client
        redisClient = redis.createClient({ url: REDIS_URL });
        redisClient.on('error', (err) => console.error('Redis Client Error:', err));
        await redisClient.connect();

        // Publisher for notifications (optional)
        redisPublisher = redis.createClient({ url: REDIS_URL });
        redisPublisher.on('error', (err) => console.error('Redis Publisher Error:', err));
        await redisPublisher.connect();

        console.log('✅ Connected to Redis');
    } catch (error) {
        console.error('❌ Failed to connect to Redis:', error);
        process.exit(1);
    }
}

// Job Queue Manager using Redis
class RedisJobQueue {
    constructor() {
        this.stats = {
            totalJobs: 0,
            submittedJobs: 0
        };
    }

    // Add job to Redis queue
    async addJob(jobData) {
        const jobId = uuidv4();
        const job = {
            id: jobId,
            data: jobData,
            status: JOB_STATUS.PENDING,
            createdAt: Date.now(),
            attempts: 0,
            maxAttempts: 3
        };

        try {
            // Store job status
            await redisClient.setEx(
                `${JOB_STATUS_PREFIX}${jobId}`, 
                3600, // 1 hour TTL
                JSON.stringify(job)
            );

            // Push job to queue (LPUSH for FIFO with BRPOP)
            await redisClient.lPush(JOB_QUEUE_KEY, JSON.stringify(job));

            this.stats.totalJobs++;
            this.stats.submittedJobs++;

            console.log(`Job ${jobId} added to Redis queue`);
            return jobId;
        } catch (error) {
            console.error('Failed to add job to Redis:', error);
            throw new Error('Failed to queue job');
        }
    }

    // Get job status and result
    async getJob(jobId) {
        try {
            // Get job status
            const jobData = await redisClient.get(`${JOB_STATUS_PREFIX}${jobId}`);
            if (!jobData) {
                return null;
            }

            const job = JSON.parse(jobData);

            // If completed, get result
            if (job.status === JOB_STATUS.COMPLETED) {
                const resultData = await redisClient.get(`${JOB_RESULTS_PREFIX}${jobId}`);
                if (resultData) {
                    job.result = JSON.parse(resultData);
                }
            }

            return job;
        } catch (error) {
            console.error('Failed to get job from Redis:', error);
            return null;
        }
    }

    // Get queue statistics
    async getStats() {
        try {
            const queueLength = await redisClient.lLen(JOB_QUEUE_KEY);
            
            return {
                ...this.stats,
                pendingJobs: queueLength,
                queueLength
            };
        } catch (error) {
            console.error('Failed to get queue stats:', error);
            return { ...this.stats, pendingJobs: 0, queueLength: 0 };
        }
    }
}

// Initialize job queue
const jobQueue = new RedisJobQueue();

// Job submission endpoint
app.post("/submit", async (req, res) => {
    try {
        const { problemId, code, testcases, timeLimit ,isSampleRun} = req.body;

        if (!code || !testcases || !Array.isArray(testcases)) {
            console.log(req.body);
            return res.status(400).json({ 
                error: "Invalid request body. Required: code, testcases (array)" 
            });
        }
        if(!isSampleRun){
            // fetch hidden testcases from the db and add them to testcases
        }

        // Add job to Redis queue
        const jobId = await jobQueue.addJob({
            code,
            testcases,
            timeLimit: timeLimit || 3,
            isSampleRun
        });

        res.json({
            jobId,
            status: JOB_STATUS.PENDING,
            message: "Job queued successfully"
        });

    } catch (error) {
        console.error("Job submission error:", error.message);
        
        if (error.message.includes("Failed to queue job")) {
            return res.status(503).json({ 
                error: "Service unavailable - unable to queue job" 
            });
        }
        
        res.status(500).json({ 
            error: "Internal server error", 
            details: error.message 
        });
    }
});

// Job status and result endpoint
app.get("/job/:jobId", async (req, res) => {
    try {
        const { jobId } = req.params;
        const job = await jobQueue.getJob(jobId);
        
        if (!job) {
            return res.status(404).json({ error: "Job not found" });
        }
        
        res.json(job);
    } catch (error) {
        console.error("Failed to get job:", error);
        res.status(500).json({ error: "Internal server error" });
    }
});

// Health check endpoint
app.get("/health", async (req, res) => {
    try {
        const queueStats = await jobQueue.getStats();
        
        // Test Redis connection
        await redisClient.ping();
        
        res.json({
            status: "healthy",
            server: "redis-job-queue-server",
            uptime: process.uptime(),
            timestamp: new Date().toISOString(),
            redis: {
                connected: true,
                url: REDIS_URL
            },
            queue: queueStats
        });
    } catch (error) {
        res.status(503).json({
            status: "unhealthy",
            error: error.message,
            redis: {
                connected: false,
                url: REDIS_URL
            }
        });
    }
});

// Statistics endpoint
app.get("/stats", async (req, res) => {
    try {
        const queueStats = await jobQueue.getStats();
        
        res.json({
            queue: queueStats,
            uptime: process.uptime(),
            timestamp: new Date().toISOString(),
            redis: {
                url: REDIS_URL,
                queueKey: JOB_QUEUE_KEY
            }
        });
    } catch (error) {
        console.error("Failed to get stats:", error);
        res.status(500).json({ error: "Internal server error" });
    }
});

// Queue info endpoint (for debugging)
app.get("/queue/info", async (req, res) => {
    try {
        const queueLength = await redisClient.lLen(JOB_QUEUE_KEY);
        
        // Get first few jobs in queue (without removing them)
        const jobs = await redisClient.lRange(JOB_QUEUE_KEY, 0, 4);
        const parsedJobs = jobs.map(job => {
            try {
                const parsed = JSON.parse(job);
                return {
                    id: parsed.id,
                    createdAt: parsed.createdAt,
                    attempts: parsed.attempts
                };
            } catch {
                return { error: "Invalid job data" };
            }
        });

        res.json({
            queueLength,
            nextJobs: parsedJobs,
            queueKey: JOB_QUEUE_KEY
        });
    } catch (error) {
        console.error("Failed to get queue info:", error);
        res.status(500).json({ error: "Internal server error" });
    }
});

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('Received SIGTERM. Performing graceful shutdown...');
    
    try {
        if (redisClient) await redisClient.quit();
        if (redisPublisher) await redisPublisher.quit();
        console.log('Redis connections closed');
    } catch (error) {
        console.error('Error closing Redis connections:', error);
    }
    
    setTimeout(() => {
        process.exit(0);
    }, 2000);
});

process.on('SIGINT', async () => {
    console.log('Received SIGINT. Shutting down...');
    
    try {
        if (redisClient) await redisClient.quit();
        if (redisPublisher) await redisPublisher.quit();
    } catch (error) {
        console.error('Error closing Redis connections:', error);
    }
    
    process.exit(0);
});

const PORT = process.env.PORT || 3000;

// Start server
async function startServer() {
    try {
        await initRedis();
        
        app.listen(PORT, () => {
            console.log(`Redis Job Queue Server running on port ${PORT}`);
            console.log('Endpoints:');
            console.log('  POST /submit - Submit new job to Redis queue');
            console.log('  GET /job/:jobId - Get job status/result');
            console.log('  GET /health - Health check');
            console.log('  GET /stats - Statistics');
            console.log('  GET /queue/info - Queue debugging info');
            console.log(`Redis URL: ${REDIS_URL}`);
            console.log(`Job Queue Key: ${JOB_QUEUE_KEY}`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

startServer();