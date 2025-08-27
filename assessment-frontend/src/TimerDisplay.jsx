import React from 'react';

function TimerDisplay({ timer }) {
  const formatTime = (sec) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };
  return <span className="font-mono text-lg text-green-400">{formatTime(timer)}</span>;
}

export default React.memo(TimerDisplay);
