import React from 'react';
import Description from './Description';
import InputFormat from './InputFormat';
import OutputFormat from './OutputFormat';
import Constraints from './Constraints';
import Example from './Example';

function QuestionPanel({ questions, currentQuestion, setCurrentQuestion, running }) {
  const currentQuestionData = questions[currentQuestion];

  return (
    <div className="w-2/5 bg-[#F7F8FD] text-black p-8 flex flex-col border-r border-[#2d2d36] overflow-y-auto">
      <div className="flex gap-2 mb-8">
        {questions.map((q, idx) => (
          <button
            key={q.id}
            className={`px-4 py-2 font-semibold rounded transition text-sm border-2 ${idx === currentQuestion ? 'bg-gray-800 border-gray-800 text-white' : 'bg-white border-gray-300 text-gray-800 hover:bg-gray-100'}`}
            onClick={() => setCurrentQuestion(idx)}
            disabled={!running}
          >
            Q{idx + 1}
          </button>
        ))}
      </div>
      <div className="mb-2 text-xs text-gray-600">Question {currentQuestion + 1} of {questions.length}</div>
      <h2 className="text-xl font-bold mb-4 text-black">{currentQuestionData.title}</h2>

      <Description question={currentQuestionData} />
      <InputFormat question={currentQuestionData} />
      <OutputFormat question={currentQuestionData} />
      <Example question={currentQuestionData} />
      <Constraints question={currentQuestionData} />
    </div>
  );
}

export default React.memo(QuestionPanel);
