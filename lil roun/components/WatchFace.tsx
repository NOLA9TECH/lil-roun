import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, MicOff, WifiOff, Key, Battery, Zap } from 'lucide-react';
import { useLiveApi } from '../hooks/use-live-api';
import { ConnectionState, VisualizerMode } from '../types';
import { Visualizer } from './Visualizer';

interface WatchFaceProps {
    visualizerMode: VisualizerMode;
    selectedColor: string;
    onModeChange: (mode: VisualizerMode) => void;
    onColorChange: (color: string) => void;
    onResetColor: () => void;
}

export const WatchFace: React.FC<WatchFaceProps> = ({ 
    visualizerMode, 
    selectedColor, 
    onModeChange, 
    onColorChange,
    onResetColor
}) => {
  const { 
      connect, disconnect, connectionState, volume, error,
      isFlashlightOn, timerEndTime, setFlashlightOn, visualizerOpacity,
      outputAudioContextRef, inputAudioContextRef
  } = useLiveApi({
      onToolCall: (name, args) => {
          if (name === 'set_appearance_mode' && args.mode) {
              onModeChange(args.mode as VisualizerMode);
          }
          if (name === 'set_interface_color' && args.color) {
              onColorChange(args.color);
          }
      }
  });
  
  const isConnected = connectionState === ConnectionState.CONNECTED;
  const isConnecting = connectionState === ConnectionState.CONNECTING;
  const [timeLeft, setTimeLeft] = useState<string | null>(null);
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null);
  const [isCharging, setIsCharging] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  
  // Track auto-connect to prevent double-firing in StrictMode
  const hasAttemptedAutoConnect = useRef(false);

  const displayColor = isConnected ? selectedColor : '#525252';

  const getErrorConfig = (err: string) => {
    const lower = err.toLowerCase();
    if (lower.includes('microphone')) return { icon: <MicOff size={28} className="text-red-400" />, text: 'Mic Denied', sub: 'Tap to Grant' };
    if (lower.includes('api key')) return { icon: <Key size={28} className="text-yellow-400" />, text: 'Missing Key', sub: 'See Setup Guide' };
    if (lower.includes('network') || lower.includes('connection')) return { icon: <WifiOff size={28} className="text-red-400" />, text: 'Offline', sub: 'Check WiFi/LTE' };
    return { icon: <AlertTriangle size={28} className="text-orange-400" />, text: 'Error', sub: err };
  };

  // 1. Auto-Start Logic (Run Once)
  useEffect(() => {
      if (hasAttemptedAutoConnect.current) return;
      hasAttemptedAutoConnect.current = true;

      const initConnection = async () => {
          try {
             await connect();
          } catch (err) {
             console.error("Auto-connect failed:", err);
          }
      };
      initConnection();

      // Keep screen awake (Wake Lock)
      let wakeLock: any = null;
      const requestWakeLock = async () => {
          if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
              try {
                  wakeLock = await (navigator as any).wakeLock.request('screen');
              } catch (err) {
                  // Silently ignore wake lock failures
              }
          }
      };
      requestWakeLock();
      
      const handleVisibilityChange = () => {
          if (document.visibilityState === 'visible') {
              requestWakeLock();
              // Try to resume audio if coming back to tab
              if (outputAudioContextRef.current?.state === 'suspended') {
                  outputAudioContextRef.current.resume();
              }
              if (inputAudioContextRef.current?.state === 'suspended') {
                  inputAudioContextRef.current.resume();
              }
          }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      
      return () => {
          if (wakeLock) wakeLock.release();
          document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
  }, [connect, outputAudioContextRef, inputAudioContextRef]);

  // 2. Audio Rescue: Resume AudioContext on ANY user interaction (Global Listener)
  useEffect(() => {
      const resumeAudio = () => {
          if (outputAudioContextRef.current && outputAudioContextRef.current.state === 'suspended') {
              outputAudioContextRef.current.resume();
          }
          if (inputAudioContextRef.current && inputAudioContextRef.current.state === 'suspended') {
              inputAudioContextRef.current.resume();
          }
      };
      window.addEventListener('click', resumeAudio);
      window.addEventListener('touchstart', resumeAudio);
      return () => {
          window.removeEventListener('click', resumeAudio);
          window.removeEventListener('touchstart', resumeAudio);
      };
  }, [outputAudioContextRef, inputAudioContextRef]);

  // Battery monitoring
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
        const updateBattery = (battery: any) => {
            setBatteryLevel(battery.level);
            setIsCharging(battery.charging);
        };

        (navigator as any).getBattery().then((battery: any) => {
            updateBattery(battery);
            battery.addEventListener('levelchange', () => updateBattery(battery));
            battery.addEventListener('chargingchange', () => updateBattery(battery));
        }).catch((e: any) => {
            // Silently ignore battery API failures
        });
    }
  }, []);

  // Timer logic
  useEffect(() => {
    if (!timerEndTime) {
        setTimeLeft(null);
        return;
    }
    const interval = setInterval(() => {
        const remaining = Math.ceil((timerEndTime - Date.now()) / 1000);
        if (remaining <= 0) {
            setTimeLeft("00:00");
            clearInterval(interval);
        } else {
            const m = Math.floor(remaining / 60).toString().padStart(2, '0');
            const s = (remaining % 60).toString().padStart(2, '0');
            setTimeLeft(`${m}:${s}`);
        }
    }, 100);
    return () => clearInterval(interval);
  }, [timerEndTime]);

  // Main Click Handler
  const handleClick = async (e: React.MouseEvent) => {
    e.preventDefault();

    // 1. Resume Audio (Fix browser autoplay blocks)
    if (outputAudioContextRef.current && outputAudioContextRef.current.state === 'suspended') {
        await outputAudioContextRef.current.resume();
    }
    if (inputAudioContextRef.current && inputAudioContextRef.current.state === 'suspended') {
        await inputAudioContextRef.current.resume();
    }

    // 2. Connect if disconnected. If connected, we just ensured audio is running.
    if (!isConnected && !isConnecting) {
        connect().catch(console.error);
    }
  };

  // Battery Visual Logic
  const getBatteryStyle = () => {
      if (batteryLevel === null) return null;
      const pct = batteryLevel * 100;
      let color = '#22c55e'; // Green
      let animate = false;

      if (isCharging) {
          color = '#60A5FA'; // Neon Blue
          animate = true;
      } else if (pct <= 20) {
          color = '#ef4444'; // Red
          animate = true;
      } else if (pct <= 50) {
          color = '#eab308'; // Yellow
      }
      return { color, animate, pct: Math.round(pct) };
  };

  const batt = getBatteryStyle();

  return (
    <div 
        className="relative w-full h-full bg-black overflow-hidden flex flex-col items-center justify-center select-none" 
        onContextMenu={(e) => e.preventDefault()}
    >
      {/* Dynamic Border */}
      <div 
        className="absolute inset-0 rounded-full border-[6px] pointer-events-none z-10 transition-colors duration-500" 
        style={{ borderColor: isConnected ? displayColor + '40' : '#1f2937' }}
      />
      
      {/* Flashlight Overlay */}
      {isFlashlightOn && (
          <button 
            className="absolute inset-0 bg-white z-[60] flex items-center justify-center w-full h-full cursor-pointer"
            onClick={() => setFlashlightOn(false)}
          >
              <div className="opacity-10 text-black text-xs font-bold mt-20">TAP TO OFF</div>
          </button>
      )}

      {/* Visualizer Layer - Completely inert */}
      <div 
        className={`absolute inset-0 pointer-events-none z-0 transition-transform duration-150 ${isPressed ? 'scale-95' : 'scale-100'}`}
        style={{ opacity: visualizerOpacity, transition: 'opacity 0.5s ease-in-out, transform 0.15s' }}
      >
        <Visualizer 
            isPlaying={isConnected} 
            volume={volume} 
            accentColor={displayColor} 
            mode={visualizerMode}
        />
      </div>

      {/* --- MAIN INTERACTION BUTTON (Full Screen) --- */}
      <button
        type="button"
        onMouseDown={() => setIsPressed(true)}
        onMouseUp={() => setIsPressed(false)}
        onMouseLeave={() => setIsPressed(false)}
        onTouchStart={() => setIsPressed(true)}
        onTouchEnd={() => setIsPressed(false)}
        onClick={handleClick}
        className="absolute inset-0 z-50 w-full h-full outline-none border-none cursor-pointer flex flex-col items-center justify-center"
        style={{ 
            touchAction: 'manipulation', 
            WebkitTapHighlightColor: 'transparent',
            backgroundColor: 'rgba(255,255,255,0.001)' // Crucial for hit-testing on transparent areas
        }}
      >
        {/* Floating Battery Indicator (Over Head) - Pointer events none so click passes to button */}
        {batt && !error && !isConnecting && (
            <div 
                className={`absolute top-[22%] left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1 rounded-full backdrop-blur-sm pointer-events-none transition-all duration-500 ${isPressed ? 'opacity-30 scale-90' : 'opacity-80'}`}
                style={{
                    boxShadow: `0 0 15px ${batt.color}40`,
                    border: `1px solid ${batt.color}30`,
                    background: 'rgba(0,0,0,0.3)'
                }}
            >
                <div className={`flex items-center gap-1.5 ${batt.animate ? 'animate-pulse' : ''}`} style={{ color: batt.color }}>
                    {isCharging ? (
                        <Zap size={12} fill="currentColor" className="drop-shadow-lg" />
                    ) : (
                        <div className="relative">
                            <Battery size={14} className="drop-shadow-lg" />
                            <div 
                                className="absolute top-[4px] left-[2px] h-[6px] bg-current rounded-[1px] transition-all duration-500"
                                style={{ width: `${Math.max(2, batt.pct * 0.08)}px` }}
                            />
                        </div>
                    )}
                    <span 
                        className="text-[10px] font-mono font-bold tracking-wider" 
                        style={{ textShadow: `0 0 10px ${batt.color}` }}
                    >
                        {batt.pct}%
                    </span>
                </div>
            </div>
        )}

        {/* Status Info Overlay */}
        <div className="absolute top-8 inset-x-0 flex flex-col items-center justify-center pointer-events-none">
            {timeLeft && (
                <div className="text-3xl font-mono font-bold drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]" style={{ color: displayColor }}>
                    {timeLeft}
                </div>
            )}
            {isConnecting && (
                <div className="mt-4 w-6 h-6 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: displayColor, borderTopColor: 'transparent' }} />
            )}
            
            {/* ALERT BOX - Pointer events auto to allow clicking the retry if needed */}
            {error && (
                <div className="mt-8 mx-auto bg-black/90 backdrop-blur-md rounded-2xl border border-red-500/50 p-4 w-[85%] flex flex-col items-center text-center shadow-[0_0_20px_rgba(220,38,38,0.3)] animate-in fade-in zoom-in slide-in-from-bottom-4 pointer-events-auto">
                    <div className="mb-2 p-2 bg-red-500/10 rounded-full">
                        {getErrorConfig(error).icon}
                    </div>
                    <p className="text-sm text-white font-bold leading-tight">{getErrorConfig(error).text}</p>
                    <p className="text-[10px] text-gray-400 mt-1 uppercase tracking-wide">{getErrorConfig(error).sub}</p>
                </div>
            )}
        </div>
      </button>
    </div>
  );
};