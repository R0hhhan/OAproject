const express = require("express");
const redis = require("redis");
const bodyParser = require("body-parser");
const fs = require("fs");
const { spawn } = require("child_process");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const util = require("util");
const os = require("os");

const execPromise = util.promisify(require("child_process").exec);
const app = express();
app.use(bodyParser.json({ limit: "10mb" }));

const DEFAULT_TIME_LIMIT = 3;
const MAX_TIME_LIMIT = 10;
const WORKER_ID = process.env.WORKER_ID || `worker_${Math.floor(Math.random() * 1000)}`;
const PORT = process.env.PORT || 3001;

// Redis configuration
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const JOB_QUEUE_KEY = 'code_execution_jobs';
const JOB_RESULTS_PREFIX = 'job_result:';
const JOB_STATUS_PREFIX = 'job_status:';
const POLL_TIMEOUT = 10; // seconds for BRPOP timeout

// Create temp directory for code execution
const tempDir = path.join(os.tmpdir(), `worker_${WORKER_ID}`);
if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
}

// Worker state
const stats = {
    startTime: Date.now(),
    jobsProcessed: 0,
    jobsSucceeded: 0,
    jobsFailed: 0,
    averageExecutionTime: 0,
    totalExecutionTime: 0,
    lastJobTime: null,
    isProcessing: false,
    currentJobId: null
};

// Redis client
let redisClient;

// Initialize Redis connection with retry logic
async function initRedis() {
    const maxRetries = 5;
    let retries = 0;
    
    while (retries < maxRetries) {
        try {
            redisClient = redis.createClient({ 
                url: REDIS_URL,
                socket: {
                    reconnectDelay: 1000,
                    connectTimeout: 10000
                }
            });
            
            redisClient.on('error', (err) => {
                console.error(`[Worker ${WORKER_ID}] Redis Error:`, err);
            });
            
            redisClient.on('connect', () => {
                console.log(`[Worker ${WORKER_ID}] Redis connecting...`);
            });
            
            redisClient.on('ready', () => {
                console.log(`[Worker ${WORKER_ID}] Redis ready`);
            });
            
            redisClient.on('end', () => {
                console.log(`[Worker ${WORKER_ID}] Redis connection ended`);
            });
            
            await redisClient.connect();
            console.log(`[Worker ${WORKER_ID}] Connected to Redis`);
            return;
        } catch (error) {
            retries++;
            console.error(`[Worker ${WORKER_ID}] Failed to connect to Redis (attempt ${retries}/${maxRetries}):`, error.message);
            
            if (retries >= maxRetries) {
                console.error(`[Worker ${WORKER_ID}] Max Redis connection retries reached`);
                process.exit(1);
            }
            
            await new Promise(resolve => setTimeout(resolve, 2000 * retries));
        }
    }
}

// Helper to exec shell
async function run(cmd, opts = {}) {
    try {
        const result = await execPromise(cmd, { 
            timeout: opts.timeout || 20000,
            maxBuffer: 1024 * 1024, // 1MB buffer
            cwd: tempDir
        });
        return result;
    } catch (error) {
        error.command = cmd;
        throw error;
    }
}

// Stats tracking
function updateStats(jobId, success, executionTime) {
    stats.jobsProcessed++;
    if (success) {
        stats.jobsSucceeded++;
    } else {
        stats.jobsFailed++;
    }
    stats.totalExecutionTime += executionTime;
    stats.averageExecutionTime = stats.totalExecutionTime / stats.jobsProcessed;
    stats.lastJobTime = Date.now();
    stats.isProcessing = false;
    stats.currentJobId = null;
}

// Redis Job Poller with long-polling
class RedisJobPoller {
    constructor() {
        this.isPolling = false;
        this.consecutiveErrors = 0;
        this.maxConsecutiveErrors = 5;
        this.pollClient = null; // Separate client for blocking operations
    }

    async start() {
        if (this.isPolling) {
            console.log(`[Worker ${WORKER_ID}] Polling already started`);
            return;
        }

        // Create separate Redis client for blocking operations
        try {
            this.pollClient = redis.createClient({ 
                url: REDIS_URL,
                socket: {
                    reconnectDelay: 1000,
                    connectTimeout: 10000
                }
            });
            await this.pollClient.connect();
            console.log(`[Worker ${WORKER_ID}] Poll client connected to Redis`);
        } catch (error) {
            console.error(`[Worker ${WORKER_ID}] Failed to create poll client:`, error);
            throw error;
        }

        this.isPolling = true;
        console.log(`[Worker ${WORKER_ID}] Starting Redis job polling with ${POLL_TIMEOUT}s timeout`);
        
        // Start long-polling loop
        this.longPoll();
    }

    async stop() {
        console.log(`[Worker ${WORKER_ID}] Stopping Redis job polling`);
        this.isPolling = false;
        
        if (this.pollClient) {
            try {
                await this.pollClient.quit();
                this.pollClient = null;
            } catch (error) {
                console.error(`[Worker ${WORKER_ID}] Error closing poll client:`, error);
            }
        }
    }

    async longPoll() {
        while (this.isPolling) {
            try {
                if (!stats.isProcessing && this.pollClient?.isReady) {
                    await this.pollForJob();
                    this.consecutiveErrors = 0;
                } else if (!this.pollClient?.isReady) {
                    console.log(`[Worker ${WORKER_ID}] Poll client not ready, waiting...`);
                    await this.sleep(1000);
                }
                
            } catch (error) {
                this.consecutiveErrors++;
                
                console.error(`[Worker ${WORKER_ID}] Poll error (${this.consecutiveErrors}/${this.maxConsecutiveErrors}):`, error.message);
                
                if (this.consecutiveErrors >= this.maxConsecutiveErrors) {
                    console.error(`[Worker ${WORKER_ID}] Too many consecutive poll errors, backing off`);
                    await this.sleep(5000);
                    this.consecutiveErrors = 0;
                } else {
                    await this.sleep(1000);
                }
            }
        }
        
        console.log(`[Worker ${WORKER_ID}] Redis polling stopped`);
    }

    async pollForJob() {
        try {
            // Use BRPOP for blocking pop with timeout
            const result = await this.pollClient.brPop(
                redis.commandOptions({ isolated: true }),
                JOB_QUEUE_KEY,
                POLL_TIMEOUT
            );

            if (result) {
                let jobData;
                try {
                    jobData = JSON.parse(result.element);
                } catch (parseError) {
                    console.error(`[Worker ${WORKER_ID}] Failed to parse job data:`, parseError);
                    return;
                }
                
                console.log(`[Worker ${WORKER_ID}] Received job ${jobData.id} from Redis queue`);
                await this.processJob(jobData);
            }
            
        } catch (error) {
            if (error.message.includes('Connection is closed') || 
                error.message.includes('Socket closed unexpectedly')) {
                throw new Error('Redis connection lost');
            } else {
                throw error;
            }
        }
    }

    async processJob(job) {
        stats.isProcessing = true;
        stats.currentJobId = job.id;
        console.log(`[Worker ${WORKER_ID}] Processing job ${job.id}`);
        
        try {
            // Validate job structure
            if (!job.data || !job.data.code || !job.data.testcases) {
                throw new Error('Invalid job data structure');
            }
            
            await this.updateJobStatus(job.id, 'processing');
            const result = await this.executeJob(job.data);
            await this.storeJobResult(job.id, result);
            
            updateStats(job.id, true, parseFloat(result.executionTime));
            console.log(`[Worker ${WORKER_ID}] Job ${job.id} completed successfully`);
            
        } catch (error) {
            console.error(`[Worker ${WORKER_ID}] Job ${job.id} failed:`, error.message);
            await this.handleJobFailure(job, error.message);
            updateStats(job.id, false, 0);
        }
    }

    async updateJobStatus(jobId, status, error = null) {
        try {
            if (!redisClient?.isReady) {
                console.warn(`[Worker ${WORKER_ID}] Redis not ready, skipping status update`);
                return;
            }
            
            const jobData = await redisClient.get(`${JOB_STATUS_PREFIX}${jobId}`);
            let job = {};
            
            if (jobData) {
                try {
                    job = JSON.parse(jobData);
                } catch (parseError) {
                    console.error(`[Worker ${WORKER_ID}] Failed to parse job status:`, parseError);
                }
            }
            
            job.status = status;
            job.updatedAt = Date.now();
            
            if (status === 'processing') {
                job.workerId = WORKER_ID;
            } else if (status === 'completed') {
                job.completedAt = Date.now();
            } else if (status === 'failed') {
                job.failedAt = Date.now();
                job.error = error;
            }

            await redisClient.setEx(
                `${JOB_STATUS_PREFIX}${jobId}`,
                3600,
                JSON.stringify(job)
            );
        } catch (err) {
            console.error(`[Worker ${WORKER_ID}] Failed to update job status:`, err.message);
        }
    }

    async storeJobResult(jobId, result) {
        try {
            if (!redisClient?.isReady) {
                throw new Error('Redis client not ready');
            }
            
            await redisClient.setEx(
                `${JOB_RESULTS_PREFIX}${jobId}`,
                3600,
                JSON.stringify(result)
            );

            await this.updateJobStatus(jobId, 'completed');
            console.log(`[Worker ${WORKER_ID}] Stored result for job ${jobId}`);
            console.log(result);
        } catch (error) {
            console.error(`[Worker ${WORKER_ID}] Failed to store job result:`, error.message);
            throw error;
        }
    }

    async handleJobFailure(job, errorMessage) {
        try {
            job.attempts = (job.attempts || 0) + 1;
            const maxAttempts = job.maxAttempts || 3;
            
            if (job.attempts < maxAttempts) {
                console.log(`[Worker ${WORKER_ID}] Job ${job.id} failed, retrying (attempt ${job.attempts}/${maxAttempts})`);
                
                if (redisClient?.isReady) {
                    await redisClient.lPush(JOB_QUEUE_KEY, JSON.stringify(job));
                    await this.updateJobStatus(job.id, 'pending', errorMessage);
                }
            } else {
                console.log(`[Worker ${WORKER_ID}] Job ${job.id} permanently failed after ${job.attempts} attempts`);
                await this.updateJobStatus(job.id, 'failed', errorMessage);
            }
        } catch (error) {
            console.error(`[Worker ${WORKER_ID}] Failed to handle job failure:`, error.message);
        }
    }

    async executeJob(jobData) {
        const { code, testcases, timeLimit } = jobData;
        const TIME_LIMIT = Math.min(timeLimit || DEFAULT_TIME_LIMIT, MAX_TIME_LIMIT);
        const startTime = Date.now();
        const uniqueId = uuidv4().substring(0, 8);
        const isWindows = os.platform() === 'win32';
        const filename = `solution_${uniqueId}.cpp`;
        const executableName = isWindows ? `solution_${uniqueId}.exe` : `solution_${uniqueId}`;
        const filePath = path.join(tempDir, filename);
        const executablePath = path.join(tempDir, executableName);

        const filesToCleanup = [filePath, executablePath];
        
        try {
            // Validate inputs
            if (!code || !Array.isArray(testcases) || testcases.length === 0) {
                throw new Error('Invalid job data: missing code or test cases');
            }

            // Write code to temp dir
            fs.writeFileSync(filePath, code, 'utf8');

            // Compile
            const compileCmd = isWindows 
                ? `g++ -O2 -std=c++17 -o "${executablePath}" "${filePath}"`
                : `g++ -O2 -std=c++17 -o "${executablePath}" "${filePath}"`;
            
            console.log(`[Worker ${WORKER_ID}] Compiling with command: ${compileCmd}`);
            
            try {
                const compileResult = await run(compileCmd, { timeout: 30000 });
                
                if (compileResult.stderr && compileResult.stderr.trim()) {
                    console.warn(`[Worker ${WORKER_ID}] Compilation warnings:`, compileResult.stderr);
                }
            } catch (compileError) {
                const errorMessage = compileError.stdout || compileError.stderr || compileError.message;
                throw new Error(`Compilation Error: ${errorMessage}`);
            }
            
            // Verify executable was created
            if (!fs.existsSync(executablePath)) {
                throw new Error('Compilation failed: executable not created');
            }

            console.log(`[Worker ${WORKER_ID}] Running ${testcases.length} test cases...`);
            const results = [];

            // Run each test case
            for (let i = 0; i < testcases.length; i++) {
                const testcase = testcases[i];
                
                if (!testcase.hasOwnProperty('input') || !testcase.hasOwnProperty('expectedOutput')) {
                    results.push({
                        testCase: i + 1,
                        verdict: "Invalid Test Case",
                        executionTime: "0.000s",
                        input: "N/A",
                        expectedOutput: "N/A",
                        actualOutput: "N/A",
                        error: "Test case missing input or expectedOutput"
                    });
                    continue;
                }
                
                const { input, expectedOutput } = testcase;
                const inputFile = `input_${uniqueId}_${i}.txt`;
                const inputFilePath = path.join(tempDir, inputFile);
                
                try {
                    fs.writeFileSync(inputFilePath, input || '', 'utf8');
                    filesToCleanup.push(inputFilePath);

                    let verdict, output = "", stderr = "";
                    const testStart = Date.now();

                    try {
                        const result = await this.runWithTimeout(executablePath, inputFilePath, TIME_LIMIT);
                        output = result.stdout.trim();
                        stderr = result.stderr.trim();
                        
                        const expectedTrimmed = (expectedOutput || '').trim();
                        if (output === expectedTrimmed) {
                            verdict = "Accepted";
                        } else {
                            verdict = "Wrong Answer";
                        }
                    } catch (error) {
                        if (error.message.includes('Timeout') || error.killed || error.signal === 'SIGTERM') {
                            verdict = "Time Limit Exceeded";
                        } else {
                            verdict = "Runtime Error";
                            stderr = error.message;
                        }
                    }

                    const execTime = ((Date.now() - testStart) / 1000).toFixed(3);
                    
                    results.push({
                        testCase: i + 1,
                        verdict,
                        executionTime: `${execTime}s`,
                        input: (input || '').substring(0, 100),
                        expectedOutput: (expectedOutput || '').substring(0, 100),
                        actualOutput: output.substring(0, 100),
                        error: stderr ? stderr.substring(0, 200) : null
                    });
                    
                    console.log(`[Worker ${WORKER_ID}] Test ${i + 1}: ${verdict} (${execTime}s)`);
                    
                } catch (testError) {
                    console.error(`[Worker ${WORKER_ID}] Error in test case ${i + 1}:`, testError.message);
                    results.push({
                        testCase: i + 1,
                        verdict: "System Error",
                        executionTime: "0.000s",
                        input: (input || '').substring(0, 100),
                        expectedOutput: (expectedOutput || '').substring(0, 100),
                        actualOutput: "",
                        error: testError.message.substring(0, 200)
                    });
                }
            }

            const executionTime = ((Date.now() - startTime) / 1000).toFixed(3);
            
            return {
                results,
                workerId: WORKER_ID,
                processingTime: `${executionTime}s`,
                timestamp: new Date().toISOString(),
                executionTime: executionTime
            };

        } catch (error) {
            console.error(`[Worker ${WORKER_ID}] Job execution error:`, error.message);
            throw error;
        } finally {
            // Safe cleanup
            filesToCleanup.forEach(file => {
                try {
                    if (fs.existsSync(file)) {
                        fs.unlinkSync(file);
                    }
                } catch (cleanupError) {
                    console.warn(`[Worker ${WORKER_ID}] Failed to cleanup ${file}:`, cleanupError.message);
                }
            });
        }
    }

    // Cross-platform timeout execution
    async runWithTimeout(executablePath, inputFile, timeLimit) {
        return new Promise((resolve, reject) => {
            const child = spawn(executablePath, [], {
                stdio: ['pipe', 'pipe', 'pipe'],
                cwd: tempDir
            });

            let stdout = '';
            let stderr = '';
            let timedOut = false;
            let resolved = false;

            const timer = setTimeout(() => {
                if (!resolved) {
                    timedOut = true;
                    child.kill('SIGTERM');
                    
                    // Force kill after 1 second if SIGTERM doesn't work
                    setTimeout(() => {
                        if (!resolved) {
                            child.kill('SIGKILL');
                        }
                    }, 1000);
                    
                    resolved = true;
                    reject(new Error('Timeout'));
                }
            }, timeLimit * 1000);

            child.stdout.on('data', (data) => {
                stdout += data.toString();
            });

            child.stderr.on('data', (data) => {
                stderr += data.toString();
            });

            child.on('close', (code) => {
                clearTimeout(timer);
                if (!resolved) {
                    resolved = true;
                    resolve({ stdout, stderr, code });
                }
            });

            child.on('error', (error) => {
                clearTimeout(timer);
                if (!resolved) {
                    resolved = true;
                    reject(error);
                }
            });

            // Send input
            try {
                if (fs.existsSync(inputFile)) {
                    const input = fs.readFileSync(inputFile, 'utf8');
                    child.stdin.write(input);
                }
                child.stdin.end();
            } catch (inputError) {
                clearTimeout(timer);
                if (!resolved) {
                    resolved = true;
                    reject(new Error(`Input error: ${inputError.message}`));
                }
            }
        });
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

const jobPoller = new RedisJobPoller();

// Health check endpoint
app.get("/health", (req, res) => {
    const memUsage = process.memoryUsage();
    const uptime = process.uptime();
    
    res.json({
        status: "healthy",
        workerId: WORKER_ID,
        port: PORT,
        uptime: uptime,
        isProcessing: stats.isProcessing,
        currentJobId: stats.currentJobId,
        redis: {
            url: REDIS_URL,
            connected: redisClient?.isReady || false,
            queueKey: JOB_QUEUE_KEY
        },
        memory: {
            used: Math.round(memUsage.heapUsed / 1024 / 1024) + ' MB',
            total: Math.round(memUsage.heapTotal / 1024 / 1024) + ' MB'
        },
        stats: {
            ...stats,
            lastJobTime: stats.lastJobTime ? new Date(stats.lastJobTime).toISOString() : null
        },
        timestamp: new Date().toISOString()
    });
});

// Stats endpoint  
app.get("/stats", (req, res) => {
    const uptime = process.uptime();
    
    res.json({
        workerId: WORKER_ID,
        uptime: uptime,
        isProcessing: stats.isProcessing,
        currentJobId: stats.currentJobId,
        redis: {
            url: REDIS_URL,
            connected: redisClient?.isReady || false,
            queueKey: JOB_QUEUE_KEY
        },
        stats: {
            ...stats,
            requestsPerSecond: stats.jobsProcessed > 0 ? 
                (stats.jobsProcessed / uptime).toFixed(2) : '0',
            successRate: stats.jobsProcessed > 0 ? 
                ((stats.jobsSucceeded / stats.jobsProcessed) * 100).toFixed(2) + '%' : '0%',
            lastJobTime: stats.lastJobTime ? new Date(stats.lastJobTime).toISOString() : null
        },
        timestamp: new Date().toISOString()
    });
});

// Graceful shutdown
process.on("SIGTERM", async () => {
    console.log(`[Worker ${WORKER_ID}] SIGTERM received, shutting down gracefully...`);
    
    await jobPoller.stop();
    
    let shutdownAttempts = 0;
    const maxShutdownAttempts = 30;
    
    while (stats.isProcessing && shutdownAttempts < maxShutdownAttempts) {
        console.log(`[Worker ${WORKER_ID}] Waiting for current job to complete...`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        shutdownAttempts++;
    }
    
    if (stats.isProcessing) {
        console.log(`[Worker ${WORKER_ID}] Force stopping during job processing`);
    }
    
    try {
        if (redisClient?.isOpen) await redisClient.quit();
        console.log(`[Worker ${WORKER_ID}] Redis connections closed`);
    } catch (error) {
        console.error(`[Worker ${WORKER_ID}] Error closing Redis connections:`, error);
    }
    
    process.exit(0);
});

process.on("SIGINT", async () => {
    console.log(`[Worker ${WORKER_ID}] SIGINT received`);
    await jobPoller.stop();
    
    try {
        if (redisClient?.isOpen) await redisClient.quit();
    } catch (error) {
        console.error(`[Worker ${WORKER_ID}] Error closing Redis connections:`, error);
    }
    
    process.exit(0);
});

app.listen(PORT, async () => {
    try {
        await initRedis();
        
        console.log(`Worker ${WORKER_ID} running on port ${PORT}`);
        console.log(`Redis URL: ${REDIS_URL}`);
        console.log(`Queue Key: ${JOB_QUEUE_KEY}`);
        console.log(`Poll Timeout: ${POLL_TIMEOUT}s`);
        
        await jobPoller.start();
        
    } catch (error) {
        console.error("Failed to start worker:", error);
        process.exit(1);
    }
});