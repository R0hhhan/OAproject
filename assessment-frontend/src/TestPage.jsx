// Updated TestPage.jsx
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import CodeEditor from './CodeEditor.jsx';
import QuestionPanel from './QuestionPanel.jsx';
import TimerDisplay from './TimerDisplay.jsx';
import { CameraProctoring } from './CameraProctoring.jsx';

const questions = [
  {
    id: 1,
    title: 'Coin piles',
    description: '\n\ You have two coin piles containing a and b coins. On each move, you can either remove one coin from the left pile and two coins from the right pile, or two coins from the left pile and one coin from the right pile.\
Your task is to efficiently find out if you can empty both the piles."',

    input:'The first input line has an integer t: the number of tests.\n\
After this, there are t lines, each of which has two integers a and b: the numbers of coins in the piles.',

    Output:'\
For each test, print \"YES\" if you can empty the piles and \"NO\" otherwise.',

    Constraints:'\
1 <= t <= 10^5\n\
0 <= a, b <= 10^9',

    Example:'\
Input:\n\
3\n\
2 1\n\
2 2\n\
3 3\n\
Output:\n\
YES\n\
NO\n\
YES',
    defaultCustomTest: "3\n2 1\n2 2\n3 3",
    sampleTestcases: [
      { input: "3\n2 1\n2 2\n3 3", expectedOutput: "YES\nNO\nYES" }
    ]
  },
  {
    id: 2,
    title: 'Sum of Array',
    description: 'Write a function that returns the sum of all numbers in an array.',
    defaultCustomTest: "5\n1 2 3 4 5",
    sampleTestcases: [
      { input: "5\n1 2 3 4 5", expectedOutput: "15" }
    ]
  }
];

const BOILERPLATES = {
  cpp: `#include <iostream>
using namespace std;

int main() {
    // Write your code here
    return 0;
}`,
  python: `def main():
    # Write your code here
    pass

if __name__ == "__main__":
    main()`,
  javascript: `function main() {
  // Write your code here
}

main();`
};

const TEST_DURATION = 20 * 60; // 20 minutes in seconds

function TestPage() {
  const [currentQuestion, setCurrentQuestion] = useState(0);
  
  // Store code states as: { questionIndex: { language: code } }
  const [codeStates, setCodeStates] = useState(() => {
    const initialStates = {};
    questions.forEach((_, questionIndex) => {
      initialStates[questionIndex] = {
        cpp: BOILERPLATES.cpp,
        python: BOILERPLATES.python,
        javascript: BOILERPLATES.javascript
      };
    });
    return initialStates;
  });

  // Store selected language for each question
  const [languageStates, setLanguageStates] = useState(() => {
    const initialLangStates = {};
    questions.forEach((_, questionIndex) => {
      initialLangStates[questionIndex] = 'cpp'; // default language
    });
    return initialLangStates;
  });

  // Store custom tests for each question
  const [customTestsStates, setCustomTestsStates] = useState(() => {
    const initialCustomTests = {};
    questions.forEach((question, questionIndex) => {
      initialCustomTests[questionIndex] = question.defaultCustomTest || "";
    });
    return initialCustomTests;
  });
  
  const [timer, setTimer] = useState(TEST_DURATION);
  const [running, setRunning] = useState(true);
  const timerRef = useRef();
  const [showCustomTests, setShowCustomTests] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [runResults, setRunResults] = useState(null);
  const [showResults, setShowResults] = useState(false);
  const [showSubmissionPanel, setShowSubmissionPanel] = useState(false);
  const [submissionResults, setSubmissionResults] = useState(null);
  const [isPolling, setIsPolling] = useState(false);
  const pollingAbortRef = useRef({ abort: false });
  const navigate = useNavigate();

  // Get current question's code for current language
  const currentLanguage = languageStates[currentQuestion];
  const currentCode = codeStates[currentQuestion][currentLanguage];
  const currentCustomTests = customTestsStates[currentQuestion];

  // Update code for current question and language
  const updateCurrentCode = useCallback((newCode) => {
    setCodeStates(prev => ({
      ...prev,
      [currentQuestion]: {
        ...prev[currentQuestion],
        [currentLanguage]: newCode
      }
    }));
  }, [currentQuestion, currentLanguage]);

  // Update language for current question
  const updateCurrentLanguage = useCallback((newLanguage) => {
    setLanguageStates(prev => ({
      ...prev,
      [currentQuestion]: newLanguage
    }));
  }, [currentQuestion]);

  // Update custom tests for current question
  const updateCurrentCustomTests = useCallback((newTests) => {
    setCustomTestsStates(prev => ({
      ...prev,
      [currentQuestion]: newTests
    }));
  }, [currentQuestion]);

  // Memoize handlers to avoid new references on every render
  const handleSetCurrentQuestion = useCallback((idx) => {
    setCurrentQuestion(idx);
  }, []);

  const SERVER_URL = 'http://localhost:3000/submit';
  const JOB_STATUS_URL = 'http://localhost:3000/job';
  // Utility function to validate and clean input
  const validateInput = (input) => {
    if (!input || typeof input !== 'string') {
      return "";
    }
    return input.trim();
  };

  // Create testcases from custom input
  const createTestcasesFromCustomInput = (customInput) => {
    const cleanInput = validateInput(customInput);
    
    if (!cleanInput) {
      // Return a basic test case for empty input
      return [{ input: "", expectedOutput: "0" }];
    }

    return [{ input: cleanInput, expectedOutput: "0" }];
  };

  const submitToServer = useCallback(async ({ questionIndex, isSampleRun, showPanel = true }) => {

    const language = languageStates[questionIndex];
    const code = codeStates[questionIndex][language];
    const problemId = questions[questionIndex].id;

    // Validate code
    const cleanCode = validateInput(code);
    if (!cleanCode || cleanCode === BOILERPLATES[language]) {
      throw new Error('Please write some code before submitting');
    }

    let testcases;
    
    if (isSampleRun) {
      // For sample runs, use custom input
      const customInput = customTestsStates[questionIndex];
      testcases = createTestcasesFromCustomInput(customInput);
    } else {
      // For actual submission, use sample testcases from the question
      testcases = questions[questionIndex].sampleTestcases || [{ input: "", expectedOutput: "0" }];
    }

    const payload = {
      problemId,
      code: cleanCode,
      language,
      isSampleRun,
      testcases
    };

    try {
      setIsSubmitting(true);
      const response = await fetch(SERVER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      const data = await response.json().catch(() => null);
      
      if (!response.ok) {
        throw new Error(data?.message || `Server responded with status ${response.status}`);
      }
      setShowSubmissionPanel(true);
        // For real submission, show results panel if it's not the final submit
        if (showPanel) {
          // Show immediate results for individual submissions (not final test submit)
          setRunResults(data);
          setShowResults(true);
          
          // Also handle polling if jobId is available
          if (data?.jobId) {
            setSubmissionResults(null);
            
            // reset abort flag and start polling
            pollingAbortRef.current.abort = false;
            const jobId = data.jobId;
            const poll = async () => {
              setIsPolling(true);
              try {
                // Long-poll loop
                // eslint-disable-next-line no-constant-condition
                while (true) {
                  if (pollingAbortRef.current.abort) break;
                  const res = await fetch(`${JOB_STATUS_URL}/${jobId}`, { method: 'GET' });
                  const jobData = await res.json().catch(() => null);
                  const status = jobData?.status || jobData?.data?.status;
                  const resultsData = jobData?.result || jobData?.data?.result;
                  if (status === 'completed' || resultsData?.results) {
                    setSubmissionResults(resultsData || jobData);
                    break;
                  }
                  // Wait before next poll
                  await new Promise(r => setTimeout(r, 1500));
                }
              } catch (e) {
                console.error('Polling error:', e);
              } finally {
                setIsPolling(false);
              }
            };
            poll();
          }
        } else {
          // Fallback success message for final submit (no panel shown)
          alert(`Successfully submitted Question ${questionIndex + 1} (${language})`);
        }
      
      return data;
    } catch (err) {
      console.error('Submission error:', err);
      const errorMessage = err.message || 'Unknown error occurred';
      
      if (isSampleRun) {
        alert(`Error running code for Q${questionIndex + 1} (${language}): ${errorMessage}`);
      } else {
        alert(`Error submitting Q${questionIndex + 1} (${language}): ${errorMessage}`);
      }
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  }, [codeStates, languageStates, customTestsStates]);

  const handleSubmitCode = useCallback(async (questionIndex = currentQuestion) => {
    try {
      await submitToServer({ questionIndex, isSampleRun: false, showPanel: true });
    } catch (err) {
      // Error already handled in submitToServer
      console.error('Submit failed:', err);
    }
  }, [submitToServer, currentQuestion]);

  useEffect(() => {
    if (timer > 0) {
      timerRef.current = setTimeout(() => setTimer(timer - 1), 1000);
    } else if (timer === 0) {
      handleSubmit(true); // auto-submit, no confirmation
    }
    return () => clearTimeout(timerRef.current);
  }, [timer]);

  const handleRun = async () => {
    const customInput = customTestsStates[currentQuestion];
    
    // Validate custom input
    if (!validateInput(customInput)) {
      if (!window.confirm('Custom input is empty. Do you want to run with empty input?')) {
        return;
      }
    }

    try {
      await submitToServer({ questionIndex: currentQuestion, isSampleRun: true });
    } catch (err) {
      // Error already handled in submitToServer
      console.error('Run failed:', err);
    }
  };

  const handleSubmit = async (auto = false) => {
    if (isSubmitting) {
      return; // Prevent double submission
    }

    const confirmMessage = auto 
      ? 'Time is up! Submitting all your solutions...' 
      : 'This will submit all your solutions and end the test. Are you sure?';
    
    if (!auto && !window.confirm(confirmMessage)) {
      return;
    }

    setRunning(false);
    
    try {
      setIsSubmitting(true);
      const results = await Promise.allSettled(
        questions.map((_, index) => submitToServer({ questionIndex: index, isSampleRun: false }))
      );

      // Check for failed submissions
      const failedSubmissions = results
        .map((result, index) => ({ result, index }))
        .filter(({ result }) => result.status === 'rejected')
        .map(({ index }) => index + 1);

      if (failedSubmissions.length > 0) {
        alert(`Warning: Questions ${failedSubmissions.join(', ')} failed to submit properly. Please check your network connection.`);
      } else {
        const message = auto 
          ? 'Time is up! All your solutions have been submitted successfully!' 
          : 'All your solutions have been submitted successfully!';
        alert(message);
      }
    } catch (error) {
      alert('Error during submission process. Some solutions may not have been submitted.');
      console.error('Submission process error:', error);
    } finally {
      setIsSubmitting(false);
      navigate('/feedback');
    }
  };

  const handleCustomTestRun = async () => {
    const customInput = validateInput(currentCustomTests);
    
    if (!customInput) {
      if (!window.confirm('Custom input is empty. Do you want to run with empty input?')) {
        return;
      }
    }

    try {
      setShowCustomTests(false);
      await submitToServer({ questionIndex: currentQuestion, isSampleRun: true ,showPanel:true});
      
    } catch (err) {
      // Error already handled in submitToServer
      console.error('Custom test run failed:', err);
    }
  };

  return (
    <>
      <header className="bg-[#18181b] text-white px-8 py-4 flex items-center justify-between shadow-md">
        <div className="text-2xl font-bold tracking-tight">Online Coding Test</div>
        
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-2">
            {/* <span><CameraProctoring running={running}/></span> */}
            <span className="text-gray-300">Time Left:</span>
            <TimerDisplay timer={timer} />
          </div>
          <button
            className="bg-red-700 hover:bg-red-800 text-white px-4 py-2 rounded transition disabled:opacity-50"
            onClick={() => handleSubmit(false)}
            disabled={!running || isSubmitting}
          >
            {isSubmitting ? 'Submitting...' : 'Submit Test'}
          </button>
        </div>
      </header>
      <div className="min-h-screen bg-[#2d2d36] flex flex-col font-sans">
        {/* Main Content */}
        <div className="flex flex-1 overflow-hidden">
          {/* Question Panel */}
          <QuestionPanel
            questions={questions}
            currentQuestion={currentQuestion}
            setCurrentQuestion={handleSetCurrentQuestion}
            running={running}
          />
          {/* Code Editor Panel */}
          <div className="w-3/5 bg-[#23272f] p-8 flex flex-col overflow-y-auto">
            <CodeEditor
              value={currentCode}
              onChange={e => updateCurrentCode(e.target.value)}
              language={currentLanguage}
              onLanguageChange={updateCurrentLanguage}
              disabled={!running}
              qindex={currentQuestion}
            />
            
            {/* Custom Tests Modal */}
            {showCustomTests && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                <div className="bg-white rounded-lg p-6 w-[600px] max-h-[80vh] overflow-y-auto shadow-xl">
                  <h2 className="text-lg font-bold mb-4 text-gray-800">
                    Custom Tests - Question {currentQuestion + 1} ({currentLanguage})
                  </h2>
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Custom Input:
                    </label>
                    <textarea
                      className="w-full h-40 p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                      value={currentCustomTests}
                      onChange={e => updateCurrentCustomTests(e.target.value)}
                      placeholder="Enter your custom test input here..."
                    />
                  </div>
                  <div className="text-sm text-gray-600 mb-4">
                    <p><strong>Note:</strong> The expected output will be set to "0" for custom runs. This is for testing your code logic with custom inputs.</p>
                    {!currentCustomTests.trim() && (
                      <p className="text-amber-600"><strong>Warning:</strong> Input is empty. Running with empty input.</p>
                    )}
                  </div>
                  <div className="flex justify-end gap-3">
                    <button
                      className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded transition"
                      onClick={() => setShowCustomTests(false)}
                      disabled={isSubmitting}
                    >
                      Cancel
                    </button>
                    <button
                      className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded transition disabled:opacity-50"
                      onClick={handleCustomTestRun}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? 'Running...' : 'Run Custom Tests'}
                    </button>
                  </div>
                </div>
              </div>
            )}
            
            {/* Submission Results Panel */}
            {showSubmissionPanel && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                <div className="bg-white rounded-lg p-6 w-[700px] max-h-[80vh] overflow-y-auto shadow-xl">
                  <h2 className="text-lg font-bold mb-4 text-gray-800">
                    Submission Results - Question {currentQuestion + 1}
                  </h2>
                  {!submissionResults ? (
                    <div className="flex flex-col items-center justify-center py-10 text-gray-700">
                      <div className="w-10 h-10 border-4 border-gray-300 border-t-blue-600 rounded-full animate-spin mb-3"></div>
                      <p className="text-sm">Waiting for judge to finish... {isPolling ? '' : '(reconnecting...)'}</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {submissionResults.results?.map((result, index) => (
                        <div key={index} className="border rounded p-4 bg-gray-50">
                          <div className="flex justify-between items-center mb-2">
                            <span className="font-medium">Test Case {result.testCase}</span>
                            <span className={`px-2 py-1 rounded text-sm ${
                              result.verdict === 'Accepted' ? 'bg-green-100 text-green-800' :
                              result.verdict === 'Wrong Answer' ? 'bg-red-100 text-red-800' :
                              result.verdict === 'Time Limit Exceeded' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-red-100 text-red-800'
                            }`}>
                              {result.verdict}
                            </span>
                          </div>
                          <div className="text-sm text-gray-600">
                            <p><strong>Execution Time:</strong> {result.executionTime}</p>
                            {result.error && <p><strong>Error:</strong> {result.error}</p>}
                            <p><strong>Output:</strong> {result.actualOutput || '(no output)'}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex justify-end mt-6">
                    <button
                      className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded transition"
                      onClick={() => {
                        pollingAbortRef.current.abort = true;
                        setShowSubmissionPanel(false);
                        setSubmissionResults(null);
                      }}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
            
            <div className="flex gap-4 mt-6 self-end">
              <button
                className="bg-blue-700 hover:bg-blue-600 text-white px-4 py-2 rounded transition disabled:opacity-50"
                onClick={() => setShowCustomTests(true)}
                disabled={!running || isSubmitting}
              >
                Custom Tests
              </button>
              <button
                className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded transition disabled:opacity-50"
                onClick={handleRun}
                disabled={!running || isSubmitting}
              >
                {isSubmitting ? 'Running...' : 'Run Code'}
              </button>
              <button
                className="bg-green-700 hover:bg-green-600 text-white px-4 py-2 rounded transition disabled:opacity-50"
                onClick={() => handleSubmitCode(currentQuestion)}
                disabled={!running || isSubmitting}
              >
                {isSubmitting ? 'Submitting...' : 'Submit Code'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default TestPage;