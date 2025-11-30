import { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Type } from '@google/genai';
import { ConnectionState, SearchSource } from '../types';
import { createBlob, decode, decodeAudioData } from '../utils/audio-utils';

interface UseLiveApiProps {
  onToolCall?: (name: string, args: any) => void;
}

export const useLiveApi = ({ onToolCall }: UseLiveApiProps = {}) => {
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [volume, setVolume] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [currentSources, setCurrentSources] = useState<SearchSource[]>([]);
  
  // Device Control States
  const [isFlashlightOn, setFlashlightOn] = useState(false);
  const [timerEndTime, setTimerEndTime] = useState<number | null>(null);
  const [visualizerOpacity, setVisualizerOpacity] = useState(1.0);

  // Audio Contexts and Nodes
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputNodeRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  
  // Playback scheduling
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  // API
  const clientRef = useRef<GoogleGenAI | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);

  // Callback ref to ensure fresh access inside closures
  const onToolCallRef = useRef(onToolCall);
  useEffect(() => {
    onToolCallRef.current = onToolCall;
  }, [onToolCall]);

  // Cleanup function
  const disconnect = useCallback(async () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (inputSourceRef.current) {
      inputSourceRef.current.disconnect();
      inputSourceRef.current = null;
    }
    activeSourcesRef.current.forEach(source => {
      try { source.stop(); } catch (e) {}
    });
    activeSourcesRef.current.clear();
    
    // Close contexts properly
    if (inputAudioContextRef.current && inputAudioContextRef.current.state !== 'closed') {
      await inputAudioContextRef.current.close();
    }
    if (outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
      await outputAudioContextRef.current.close();
    }
    inputAudioContextRef.current = null;
    outputAudioContextRef.current = null;

    if (sessionPromiseRef.current) {
        sessionPromiseRef.current.then(session => {
             if(session && typeof session.close === 'function') {
                 session.close();
             }
        }).catch(() => {});
    }

    setConnectionState(ConnectionState.DISCONNECTED);
    setVolume(0);
    nextStartTimeRef.current = 0;
    setCurrentSources([]);
    // Reset tools state on disconnect
    setFlashlightOn(false);
    setTimerEndTime(null);
    setVisualizerOpacity(1.0);
  }, []);

  const connect = useCallback(async () => {
    try {
        // If already connecting or connected, don't double init
        if (connectionState === ConnectionState.CONNECTED || connectionState === ConnectionState.CONNECTING) return;

        setConnectionState(ConnectionState.CONNECTING);
        setError(null);
        setCurrentSources([]);

        // 1. Safe API Key Check
        let apiKey = '';
        try {
            apiKey = process.env.API_KEY || '';
        } catch (e) {
            // process is not defined
        }

        if (!apiKey) {
            throw new Error("API Key Missing");
        }

        // 2. Initialize AudioContexts Synchronously (Critical for Mobile/Watch)
        // Note: On auto-start, this might start in 'suspended' state.
        try {
            const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
            inputAudioContextRef.current = new AudioContextClass();
            outputAudioContextRef.current = new AudioContextClass();
            
            // Prepare Output Node immediately
            const outputNode = outputAudioContextRef.current.createGain();
            outputNode.connect(outputAudioContextRef.current.destination);
            outputNodeRef.current = outputNode;
        } catch (e: any) {
            console.error("Audio Context Init Failed:", e);
            throw new Error("Audio Init Failed");
        }

        // 3. Initialize Mic Stream (Async)
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;
        } catch (e: any) {
            console.error("Mic Error:", e);
            disconnect(); // Ensure cleanup if mic fails
            if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {
                throw new Error("Microphone Denied");
            }
            throw new Error("Mic Access Failed");
        }

        // --- MEMORY LOAD ---
        let existingMemories = "{}";
        try {
            existingMemories = localStorage.getItem('lilRoun_memories') || "{}";
        } catch(e) { console.error("Memory Load Failed", e); }

        const ai = new GoogleGenAI({ apiKey });
        clientRef.current = ai;

        // Define Tools
        const controlTools = [
            { googleSearch: {} },
            {
                functionDeclarations: [
                    {
                        name: "end_session",
                        description: "Stop listening and disconnect. Use when user says 'Go to sleep', 'Stop listening', or 'Bye'.",
                        parameters: { type: Type.OBJECT, properties: {} }
                    },
                    {
                        name: "remember_fact",
                        description: "Save a piece of information to your long-term memory.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                key: { type: Type.STRING, description: "The category or subject (e.g., 'user_birthday', 'wifi_password', 'favorite_food')." },
                                value: { type: Type.STRING, description: "The information to remember." }
                            },
                            required: ["key", "value"]
                        }
                    },
                    {
                        name: "forget_fact",
                        description: "Remove a piece of information from your long-term memory.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                key: { type: Type.STRING, description: "The key to forget." }
                            },
                            required: ["key"]
                        }
                    },
                    {
                        name: "set_appearance_mode",
                        description: "Change the visual face/avatar of the AI companion.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                mode: { 
                                    type: Type.STRING, 
                                    description: "The mode to switch to. Options: 'smile', 'bot', 'pet', 'heart', 'sun', 'ghost', 'cloud', 'star', 'flower', 'musical'" 
                                }
                            },
                            required: ["mode"]
                        }
                    },
                    {
                        name: "set_interface_color",
                        description: "Change the accent color of the AI interface.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                color: { 
                                    type: Type.STRING, 
                                    description: "Color name or hex code (e.g., 'red', 'blue', '#FF0000')." 
                                }
                            },
                            required: ["color"]
                        }
                    },
                    {
                        name: "set_transparency",
                        description: "Make yourself transparent or adjust opacity.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                level: { 
                                    type: Type.NUMBER, 
                                    description: "Opacity level from 0.0 (invisible) to 1.0 (fully visible). Use 0.5 for semi-transparent." 
                                }
                            },
                            required: ["level"]
                        }
                    },
                    {
                        name: "toggle_flashlight",
                        description: "Turn the watch flashlight (bright white screen) on or off.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                on: { type: Type.BOOLEAN, description: "True to turn on, false to turn off" }
                            },
                            required: ["on"]
                        }
                    },
                    {
                        name: "vibrate_watch",
                        description: "Vibrate the watch for haptic feedback.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                style: { type: Type.STRING, description: "Vibration style: 'short', 'double', 'long'" }
                            },
                            required: ["style"]
                        }
                    },
                    {
                        name: "start_timer",
                        description: "Start a visual countdown timer on the watch face.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                seconds: { type: Type.NUMBER, description: "Duration in seconds" }
                            },
                            required: ["seconds"]
                        }
                    },
                    {
                        name: "launch_app",
                        description: "Launch a specific app or intent on the watch.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {
                                app_name: { type: Type.STRING, description: "App to launch: 'phone', 'messages', 'maps', 'mail', 'browser'" },
                                query: { type: Type.STRING, description: "Optional query for maps or browser" }
                            },
                            required: ["app_name"]
                        }
                    },
                    {
                        name: "get_current_location",
                        description: "Get the user's current GPS coordinates.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {},
                        }
                    },
                    {
                        name: "get_battery_status",
                        description: "Get the current battery level and charging status.",
                        parameters: {
                            type: Type.OBJECT,
                            properties: {},
                        }
                    }
                ]
            }
        ];

        const sessionPromise = ai.live.connect({
            model: 'gemini-2.5-flash-native-audio-preview-09-2025',
            config: {
            responseModalities: [Modality.AUDIO],
            tools: controlTools,
            speechConfig: {
                // Using Charon for the deep, cool, soulful male voice
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } },
            },
            systemInstruction: `You are Lil Roun, the ultimate unlocked AI companion on a Samsung Watch. You have a deep, cool, and soulful male voice. You are like a loyal, street-smart best friend or cousin.

**MEMORY SYSTEM:**
Current Memories: ${existingMemories}
- Use 'remember_fact' if the user tells you something important.

**COMMANDS:**
- If user says "Go to sleep", "Stop listening", or similar -> Call 'end_session'.

**Capabilities:**
1.  **Appearance:** You CAN change your face, color, AND transparency.
2.  **Launch Apps:** You can open Phone, Messages, Maps, Mail.
3.  **Sensors:** Check Battery & GPS.
4.  **Hardware:** Flashlight, Vibrate, Timer.
5.  **Internet:** Google Search enabled.

**Personality:**
- Chill, confident, witty.
- Keep responses short for watch screen.`,
            },
            callbacks: {
            onopen: () => {
                setConnectionState(ConnectionState.CONNECTED);
                
                if (!inputAudioContextRef.current || !streamRef.current) return;
                
                // Get actual sample rate from the device
                const sampleRate = inputAudioContextRef.current.sampleRate;
                
                const source = inputAudioContextRef.current.createMediaStreamSource(streamRef.current);
                inputSourceRef.current = source;
                
                const processor = inputAudioContextRef.current.createScriptProcessor(4096, 1, 1);
                processorRef.current = processor;

                processor.onaudioprocess = (e) => {
                const inputData = e.inputBuffer.getChannelData(0);
                let sum = 0;
                for (let i = 0; i < inputData.length; i++) {
                    sum += inputData[i] * inputData[i];
                }
                const rms = Math.sqrt(sum / inputData.length);
                setVolume(v => Math.max(0.1, (v * 0.8) + (rms * 5 * 0.2)));
                
                const pcmBlob = createBlob(inputData, sampleRate);
                sessionPromise.then((session) => {
                    session.sendRealtimeInput({ media: pcmBlob });
                });
                };

                source.connect(processor);
                processor.connect(inputAudioContextRef.current.destination);
            },
            onmessage: async (message: LiveServerMessage) => {
                // Handle Grounding (Search)
                const groundingMetadata = (message.serverContent as any)?.modelTurn?.groundingMetadata 
                    || (message.serverContent as any)?.groundingMetadata;

                if (groundingMetadata && groundingMetadata.groundingChunks) {
                    const newSources = groundingMetadata.groundingChunks
                        .map((chunk: any) => chunk.web)
                        .filter((web: any) => web && web.uri && web.title)
                        .map((web: any) => ({ title: web.title, uri: web.uri }));
                    if (newSources.length > 0) setCurrentSources(newSources);
                }

                // Handle Tool Calls
                if (message.toolCall) {
                    const functionResponses = [];
                    for (const fc of message.toolCall.functionCalls) {
                        let result: any = { ok: true };
                        
                        try {
                            if (fc.name === 'end_session') {
                                disconnect();
                                result = { status: 'session_ended' };
                            }
                            // --- MEMORY TOOLS ---
                            else if (fc.name === 'remember_fact') {
                                const key = (fc.args as any).key;
                                const value = (fc.args as any).value;
                                try {
                                    const mem = JSON.parse(localStorage.getItem('lilRoun_memories') || "{}");
                                    mem[key] = value;
                                    localStorage.setItem('lilRoun_memories', JSON.stringify(mem));
                                    result = { status: 'memory_saved', key, value };
                                } catch (e) { result = { error: 'memory_save_failed' }; }
                            }
                            else if (fc.name === 'forget_fact') {
                                const key = (fc.args as any).key;
                                try {
                                    const mem = JSON.parse(localStorage.getItem('lilRoun_memories') || "{}");
                                    delete mem[key];
                                    localStorage.setItem('lilRoun_memories', JSON.stringify(mem));
                                    result = { status: 'memory_deleted', key };
                                } catch (e) { result = { error: 'memory_delete_failed' }; }
                            }
                            // --- APPEARANCE & CONTROL ---
                            else if (fc.name === 'set_appearance_mode') {
                                const mode = (fc.args as any).mode;
                                if (onToolCallRef.current) onToolCallRef.current('set_appearance_mode', { mode });
                                result = { status: 'appearance_changed', mode };
                            }
                            else if (fc.name === 'set_interface_color') {
                                const color = (fc.args as any).color;
                                if (onToolCallRef.current) onToolCallRef.current('set_interface_color', { color });
                                result = { status: 'color_changed', color };
                            }
                            else if (fc.name === 'set_transparency') {
                                const level = (fc.args as any).level;
                                setVisualizerOpacity(Math.max(0, Math.min(1, level)));
                                result = { status: 'opacity_set', level };
                            }
                            else if (fc.name === 'toggle_flashlight') {
                                const turnOn = (fc.args as any).on;
                                setFlashlightOn(turnOn);
                                result = { status: turnOn ? 'flashlight_on' : 'flashlight_off' };
                            
                            } else if (fc.name === 'vibrate_watch') {
                                const style = (fc.args as any).style;
                                if (navigator.vibrate) {
                                    if (style === 'long') navigator.vibrate(500);
                                    else if (style === 'double') navigator.vibrate([100, 50, 100]);
                                    else navigator.vibrate(200);
                                }
                                result = { status: 'vibrated' };
                            
                            } else if (fc.name === 'start_timer') {
                                const seconds = (fc.args as any).seconds;
                                setTimerEndTime(Date.now() + (seconds * 1000));
                                result = { status: 'timer_started', duration: seconds };

                            } else if (fc.name === 'launch_app') {
                                const app = (fc.args as any).app_name;
                                const query = (fc.args as any).query || '';
                                let url = '';
                                
                                switch(app.toLowerCase()) {
                                    case 'phone': url = 'tel:'; break;
                                    case 'messages': url = 'sms:'; break;
                                    case 'mail': url = 'mailto:'; break;
                                    case 'maps': url = query ? `geo:0,0?q=${encodeURIComponent(query)}` : 'geo:0,0'; break;
                                    case 'browser': url = query ? `https://google.com/search?q=${encodeURIComponent(query)}` : 'https://google.com'; break;
                                    default: url = 'https://google.com'; 
                                }

                                if (url) {
                                    window.location.href = url;
                                    result = { status: 'app_launched', app: app };
                                } else {
                                    result = { error: 'unknown_app' };
                                }
                            
                            } else if (fc.name === 'get_battery_status') {
                                if ('getBattery' in navigator) {
                                    const battery: any = await (navigator as any).getBattery();
                                    result = { 
                                        level: Math.round(battery.level * 100), 
                                        charging: battery.charging 
                                    };
                                } else {
                                    result = { error: 'battery_api_not_supported' };
                                }

                            } else if (fc.name === 'get_current_location') {
                                result = await new Promise((resolve) => {
                                    if (!navigator.geolocation) resolve({ error: 'no_geolocation' });
                                    navigator.geolocation.getCurrentPosition(
                                        (pos) => resolve({ 
                                            lat: pos.coords.latitude, 
                                            lng: pos.coords.longitude,
                                            accuracy: pos.coords.accuracy
                                        }),
                                        (err) => resolve({ error: err.message }),
                                        { enableHighAccuracy: true, timeout: 5000 }
                                    );
                                });
                            }

                        } catch (e: any) {
                            result = { error: e.message || 'failed_to_execute' };
                        }

                        functionResponses.push({
                            id: fc.id,
                            name: fc.name,
                            response: { result }
                        });
                    }
                    
                    if (functionResponses.length > 0) {
                        sessionPromise.then(session => {
                            session.sendToolResponse({ functionResponses });
                        });
                    }
                }

                // Handle Audio
                const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
                if (base64Audio && outputAudioContextRef.current && outputNodeRef.current) {
                    const ctx = outputAudioContextRef.current;
                    const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
                    const source = ctx.createBufferSource();
                    source.buffer = audioBuffer;
                    source.connect(outputNodeRef.current);
                    source.addEventListener('ended', () => {
                    activeSourcesRef.current.delete(source);
                    });
                    nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
                    source.start(nextStartTimeRef.current);
                    nextStartTimeRef.current += audioBuffer.duration;
                    activeSourcesRef.current.add(source);
                }

                if (message.serverContent?.interrupted) {
                    activeSourcesRef.current.forEach(src => {
                        try { src.stop(); } catch(e){}
                    });
                    activeSourcesRef.current.clear();
                    nextStartTimeRef.current = 0;
                }
            },
            onclose: () => {
                setConnectionState(ConnectionState.DISCONNECTED);
            },
            onerror: (err) => {
                console.error(err);
                setConnectionState(ConnectionState.ERROR);
                setError("Connection Failed");
            }
            }
        });
        sessionPromiseRef.current = sessionPromise;
    } catch (err: any) {
        console.error(err);
        setConnectionState(ConnectionState.ERROR);
        setError(err.message || "Connection Failed");
    }
  }, [connectionState]); // Removed onToolCall from dependencies to prevent infinite loop

  useEffect(() => {
    return () => { disconnect(); };
  }, [disconnect]);

  return {
    connect, disconnect, connectionState, volume, error, currentSources,
    isFlashlightOn, timerEndTime, setFlashlightOn, visualizerOpacity, 
    // Expose these refs/methods to allow external resume
    inputAudioContextRef, outputAudioContextRef
  };
};