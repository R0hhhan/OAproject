import React from 'react';

function Example({ question }) {
  // Handle both old format (description field) and new format (separate Example field)
  const description = question.description || '';
  let exampleContent = null;

  if (question.Example) {
    // New format: use the separate Example field
    exampleContent = question.Example;
  } else if (description.includes('Example')) {
    // Old format: extract from description
    const exampleIndex = description.indexOf('Example');

    if (exampleIndex !== -1) {
      exampleContent = description.substring(exampleIndex).trim();
    }
  }

  if (!exampleContent) {
    return null; // No Example section found
  }

  return (
    <div className="mb-6">
      <h3 className="text-lg font-semibold mb-3 text-gray-800">Example</h3>
      <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
        <p className="text-gray-700 whitespace-pre-line leading-relaxed">{exampleContent}</p>
      </div>
    </div>
  );
}

export default React.memo(Example);
