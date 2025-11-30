import React, { useState, useEffect } from 'react';
import { WatchFace } from './components/WatchFace';
import { VisualizerMode } from './types';

// Helper to get default colors for each face
const getModeDefaultColor = (mode: VisualizerMode): string => {
  switch (mode) {
      case 'smile': return '#60A5FA'; // Blue
      case 'heart': return '#F472B6'; // Pink
      case 'sun': return '#FB923C'; // Orange
      case 'cloud': return '#E2E8F0'; // White
      case 'pet': return '#D97706'; // Amber
      case 'ghost': return '#A7F3D0'; // Mint
      case 'star': return '#FEF08A'; // Pale Yellow
      case 'flower': return '#F87171'; // Red
      case 'musical': return '#C084FC'; // Purple
      case 'bot': return '#22D3EE'; // Cyan
      default: return '#60A5FA';
  }
};

type ColorPreferences = Partial<Record<VisualizerMode, string>>;

const App: React.FC = () => {
  const [mode, setMode] = useState<VisualizerMode>('smile');
  
  // Load preferences from local storage
  const [preferences, setPreferences] = useState<ColorPreferences>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const saved = localStorage.getItem('lilRounColors');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      console.error("Failed to load color preferences", e);
      return {};
    }
  });

  const handleColorChange = (newColor: string) => {
    const newPrefs = { ...preferences, [mode]: newColor };
    setPreferences(newPrefs);
    localStorage.setItem('lilRounColors', JSON.stringify(newPrefs));
  };

  const handleResetColor = () => {
    const newPrefs = { ...preferences };
    delete newPrefs[mode];
    setPreferences(newPrefs);
    localStorage.setItem('lilRounColors', JSON.stringify(newPrefs));
  };

  const handleModeChange = (newMode: VisualizerMode) => {
    setMode(newMode);
  };

  // Determine active color for current mode: Preference > Default
  const activeColor = preferences[mode] || getModeDefaultColor(mode);

  return (
    <div className="w-full h-full bg-black overflow-hidden relative font-sans">
      <WatchFace 
          visualizerMode={mode} 
          selectedColor={activeColor} 
          onModeChange={handleModeChange}
          onColorChange={handleColorChange}
          onResetColor={handleResetColor}
      />
    </div>
  );
};

export default App;