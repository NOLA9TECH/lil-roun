export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR',
}

export type VisualizerMode = 
  | 'smile' 
  | 'bot' 
  | 'heart' 
  | 'sun' 
  | 'pet' 
  | 'ghost' 
  | 'musical' 
  | 'flower' 
  | 'star' 
  | 'cloud';

export interface AudioVisualizerProps {
  isPlaying: boolean;
  volume: number; // 0.0 to 1.0
  accentColor?: string;
  mode: VisualizerMode;
}

export interface SearchSource {
  title: string;
  uri: string;
}