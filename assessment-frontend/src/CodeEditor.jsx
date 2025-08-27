// Updated CodeEditor.jsx
import React, { useState, useEffect } from 'react';
import MonacoEditor from '@monaco-editor/react';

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

function CodeEditor({ 
  value, 
  onChange, 
  language, 
  onLanguageChange, 
  disabled, 
  qindex, 
  height = "500px" 
}) {
  const [internalValue, setInternalValue] = useState(value || '');

  // Sync with parent value when it changes externally
  useEffect(() => {
    if (value !== internalValue) {
      setInternalValue(value || '');
    }
  }, [value]);

  const handleChange = (val) => {
    setInternalValue(val);
    if (typeof onChange === 'function') {
      onChange({ target: { value: val } });
    }
  };

  const handleLanguageChange = (newLanguage) => {
    if (typeof onLanguageChange === 'function') {
      onLanguageChange(newLanguage);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="mb-2 flex items-center justify-between">
        <label className="font-medium text-gray-300">Your Solution:</label>
        <div>
          <label htmlFor="language-select" className="mr-2 font-medium text-gray-300">
            Language:
          </label>
          <select
            id="language-select"
            value={language}
            onChange={e => handleLanguageChange(e.target.value)}
            className="bg-[#23272f] text-white border border-gray-600 rounded px-2 py-1"
            disabled={disabled}
          >
            <option value="cpp">C++</option>
            <option value="python">Python</option>
            <option value="javascript">JavaScript</option>
          </select>
        </div>
      </div>
      <MonacoEditor
        height={height}
        language={language}
        value={internalValue}
        onChange={handleChange}
        options={{
          readOnly: disabled,
          fontSize: 16,
          minimap: { enabled: false },
          theme: "vs-dark",
        }}
      />
    </div>
  );
}

export default React.memo(CodeEditor);