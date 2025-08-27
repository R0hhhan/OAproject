const axios = require('axios');

const SERVER_URL = 'http://localhost:3000';

// Test job data
const testJob = {
    code: `
#include <iostream>
using namespace std;

int main() {
    int a, b;
    cin >> a >> b;
    cout << a + b << endl;
    return 0;
}`,
    testcases: [
        {
            input: "2 3",
            expectedOutput: "5"
        },
        {
            input: "10 20", 
            expectedOutput: "30"
        }
    ],
    timeLimit: 3
};

async function testRedisQueueSystem() {
    console.log('🧪 Testing Redis Queue and Long-Polling System\n');
    
    try {
        // 1. Submit a job
        console.log('1️⃣ Submitting test job...');
        const submitResponse = await axios.post(`${SERVER_URL}/submit`, testJob);
        console.log('✅ Job submitted:', submitResponse.data);
        
        const jobId = submitResponse.data.jobId;
        console.log(`📝 Job ID: ${jobId}\n`);
        
        // 2. Check job status immediately
        console.log('2️⃣ Checking initial job status...');
        const initialStatus = await axios.get(`${SERVER_URL}/job/${jobId}`);
        console.log('📊 Initial status:', initialStatus.data);
        console.log('');
        
        // 3. Poll for job completion
        console.log('3️⃣ Polling for job completion...');
        let attempts = 0;
        const maxAttempts = 60; // 60 seconds timeout for Redis processing
        
        while (attempts < maxAttempts) {
            const statusResponse = await axios.get(`${SERVER_URL}/job/${jobId}`);
            const status = statusResponse.data.status;
            
            console.log(`⏳ Attempt ${attempts + 1}: Status = ${status}`);
            
            if (status === 'completed') {
                console.log('✅ Job completed successfully!');
                console.log('📋 Final result:', JSON.stringify(statusResponse.data, null, 2));
                break;
            } else if (status === 'failed') {
                console.log('❌ Job failed:', statusResponse.data.error);
                break;
            }
            
            await sleep(1000); // Wait 1 second
            attempts++;
        }
        
        if (attempts >= maxAttempts) {
            console.log('⏰ Timeout waiting for job completion');
        }
        
        // 4. Check server stats
        console.log('\n4️⃣ Checking server statistics...');
        const statsResponse = await axios.get(`${SERVER_URL}/stats`);
        console.log('📈 Server stats:', JSON.stringify(statsResponse.data, null, 2));
        
        // 5. Check Redis queue info
        console.log('\n5️⃣ Checking Redis queue info...');
        const queueResponse = await axios.get(`${SERVER_URL}/queue/info`);
        console.log('📊 Queue info:', JSON.stringify(queueResponse.data, null, 2));
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        if (error.response) {
            console.error('Response data:', error.response.data);
        }
    }
}

async function testMultipleJobs() {
    console.log('\n🔄 Testing Multiple Jobs with Redis Queue\n');
    
    try {
        const jobIds = [];
        
        // Submit multiple jobs
        console.log('📤 Submitting 5 jobs simultaneously...');
        for (let i = 0; i < 5; i++) {
            const response = await axios.post(`${SERVER_URL}/submit`, {
                ...testJob,
                code: testJob.code.replace('a + b', `a + b + ${i}`) // Slightly different code
            });
            jobIds.push(response.data.jobId);
            console.log(`✅ Job ${i + 1} submitted: ${response.data.jobId}`);
        }
        
        // Check queue status
        console.log('\n📊 Checking queue status after submission...');
        const queueInfo = await axios.get(`${SERVER_URL}/queue/info`);
        console.log(`Queue length: ${queueInfo.data.queueLength}`);
        
        // Monitor all jobs
        console.log('\n📊 Monitoring all jobs...');
        let completedJobs = 0;
        let attempts = 0;
        const maxAttempts = 120; // 2 minutes for multiple jobs
        
        while (completedJobs < jobIds.length && attempts < maxAttempts) {
            console.log(`\n--- Attempt ${attempts + 1} ---`);
            completedJobs = 0;
            
            for (const jobId of jobIds) {
                const statusResponse = await axios.get(`${SERVER_URL}/job/${jobId}`);
                const status = statusResponse.data.status;
                console.log(`Job ${jobId.substring(0, 8)}: ${status}`);
                
                if (status === 'completed' || status === 'failed') {
                    completedJobs++;
                }
            }
            
            if (completedJobs < jobIds.length) {
                await sleep(2000);
            }
            attempts++;
        }
        
        console.log(`\n✅ ${completedJobs}/${jobIds.length} jobs completed`);
        
        // Final queue status
        const finalQueueInfo = await axios.get(`${SERVER_URL}/queue/info`);
        console.log(`📊 Final queue length: ${finalQueueInfo.data.queueLength}`);
        
    } catch (error) {
        console.error('❌ Multiple jobs test failed:', error.message);
    }
}

async function testServerHealth() {
    console.log('\n🏥 Testing Server Health\n');
    
    try {
        const healthResponse = await axios.get(`${SERVER_URL}/health`);
        console.log('✅ Server health:', JSON.stringify(healthResponse.data, null, 2));
        
        // Check Redis connection specifically
        if (healthResponse.data.redis && healthResponse.data.redis.connected) {
            console.log('✅ Redis connection: OK');
        } else {
            console.log('❌ Redis connection: FAILED');
        }
        
    } catch (error) {
        console.error('❌ Health check failed:', error.message);
    }
}

async function testJobNotFound() {
    console.log('\n🔍 Testing Job Not Found\n');
    
    try {
        const fakeJobId = 'fake-job-id-12345';
        const response = await axios.get(`${SERVER_URL}/job/${fakeJobId}`);
        console.log('❌ Expected 404 but got:', response.data);
    } catch (error) {
        if (error.response && error.response.status === 404) {
            console.log('✅ Job not found test passed (404 returned)');
        } else {
            console.error('❌ Unexpected error:', error.message);
        }
    }
}

async function testInvalidJobSubmission() {
    console.log('\n❌ Testing Invalid Job Submission\n');
    
    try {
        // Test missing code
        const response1 = await axios.post(`${SERVER_URL}/submit`, {
            testcases: testJob.testcases
        });
        console.log('❌ Expected 400 but got:', response1.data);
    } catch (error) {
        if (error.response && error.response.status === 400) {
            console.log('✅ Missing code test passed (400 returned)');
        } else {
            console.error('❌ Unexpected error:', error.message);
        }
    }
    
    try {
        // Test invalid testcases
        const response2 = await axios.post(`${SERVER_URL}/submit`, {
            code: testJob.code,
            testcases: "invalid"
        });
        console.log('❌ Expected 400 but got:', response2.data);
    } catch (error) {
        if (error.response && error.response.status === 400) {
            console.log('✅ Invalid testcases test passed (400 returned)');
        } else {
            console.error('❌ Unexpected error:', error.message);
        }
    }
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function runAllTests() {
    console.log('🚀 Starting Redis Queue and Long-Polling System Tests\n');
    console.log('Prerequisites:');
    console.log('1. Redis server running on localhost:6379');
    console.log('2. Server running on port 3000');
    console.log('3. At least one worker running and connected to Redis\n');
    
    await testServerHealth();
    await testInvalidJobSubmission();
    await testJobNotFound();
    await testRedisQueueSystem();
    await testMultipleJobs();
    
    console.log('\n🎉 All Redis queue tests completed!');
    console.log('\n📋 Summary:');
    console.log('- Jobs are submitted to Redis queue via server');
    console.log('- Workers long-poll Redis queue using BRPOP');
    console.log('- Results are stored in Redis and retrieved via server');
    console.log('- No direct worker-server communication needed');
    console.log('- System scales automatically with worker count');
}

// Run tests if this file is executed directly
if (require.main === module) {
    runAllTests().catch(console.error);
}

module.exports = {
    testRedisQueueSystem,
    testMultipleJobs,
    testServerHealth,
    testJobNotFound,
    testInvalidJobSubmission,
    runAllTests
};
