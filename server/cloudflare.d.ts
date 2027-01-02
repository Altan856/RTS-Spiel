/** Nur die Teile der Cloudflare-Umgebung, die `worker.ts` benutzt. */
declare module 'cloudflare:workers' {
  export class DurableObject<Env> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
    fetch(request: Request): Promise<Response>;
    webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void | Promise<void>;
    webSocketClose(socket: WebSocket): void | Promise<void>;
    webSocketError(socket: WebSocket): void | Promise<void>;
    alarm(): void | Promise<void>;
  }
}
interface DurableObjectState {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    delete(key: string): Promise<boolean>;
    put(key: string, value: unknown): Promise<void>;
    deleteAll(): Promise<void>;
    setAlarm(at: number): Promise<void>;
    deleteAlarm(): Promise<void>;
  };
  acceptWebSocket(socket: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
  blockConcurrencyWhile<T>(run: () => Promise<T>): Promise<T>;
  setWebSocketAutoResponse(pair: WebSocketRequestResponsePair): void;
  getWebSocketAutoResponseTimestamp(socket: WebSocket): Date | null;
}
declare class WebSocketRequestResponsePair {
  constructor(request: string, response: string);
}
interface DurableObjectNamespace<_T> {
  getByName(name: string): { fetch(request: Request): Promise<Response> };
}
interface WebSocket {
  accept(): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}
declare class WebSocketPair {
  0: WebSocket;
  1: WebSocket;
}
interface ResponseInit {
  webSocket?: WebSocket;
}
