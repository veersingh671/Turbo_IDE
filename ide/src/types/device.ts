export interface SerialPortInfo {
  port: string;
  manufacturer?: string;
  description?: string;
  vendorId?: string;
  productId?: string;
}

export type LineEnding = 'none' | 'nl' | 'cr' | 'both';

export interface SerialConnectionState {
  isConnected: boolean;
  port: string;
  baudRate: number;
  lineEnding: LineEnding;
  autoScroll: boolean;
  timestamps: boolean;
  bytesReceived: number;
  bytesSent: number;
}
