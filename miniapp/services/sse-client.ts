const app = getApp<IAppOption>();

export interface SSEMessage {
  type: string;
  text?: string;
  options?: Array<{ id: string; text: string; hint?: string }>;
  changes?: Record<string, unknown>;
  chapter?: string;
  title?: string;
  endingId?: string;
  name?: string;
  isGood?: boolean;
  eventId?: string;
  narrative?: string;
  choices?: Array<{ id: string; text: string; available: boolean }>;
  turnId?: string;
}

export interface SSECallbacks {
  onStart?: (turnId: string) => void;
  onNarrativeDelta?: (text: string) => void;
  onNarrativeEnd?: () => void;
  onStateUpdate?: (changes: Record<string, unknown>) => void;
  onOptions?: (options: SSEMessage["options"]) => void;
  onChapterTransition?: (chapter: string, title?: string) => void;
  onEnding?: (endingId: string, name: string, isGood: boolean) => void;
  onEvent?: (eventId: string, name: string, narrative: string, choices: SSEMessage["choices"]) => void;
  onDone?: () => void;
  onError?: (error: string) => void;
}

export class SSEClient {
  private requestTask: WechatMiniprogram.RequestTask | null = null;
  private buffer = "";
  private callbacks: SSECallbacks;
  private closed = false;
  /** 上一 chunk 末尾未完整的多字节 UTF-8 序列，拼到下一 chunk 再解码 */
  private pendingBytes = new Uint8Array(0);

  constructor(callbacks: SSECallbacks) {
    this.callbacks = callbacks;
  }

  connect(path: string, body: Record<string, unknown>): void {
    const serverUrl = app.globalData.serverUrl;
    const url = `${serverUrl}${path}`;

    this.closed = false;
    this.buffer = "";
    this.pendingBytes = new Uint8Array(0);

    this.requestTask = wx.request({
      url,
      method: "POST",
      enableChunked: true,
      enableHttp2: false,
      responseType: "arraybuffer",
      timeout: 300000,
      header: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${app.globalData.token}`,
        "Accept": "text/event-stream",
      },
      data: JSON.stringify(body),
      success: () => { /* handled by onChunkReceived */ },
      fail: (err) => {
        if (!this.closed) {
          this.callbacks.onError?.(`Request failed: ${err.errMsg}`);
        }
      },
    });

    this.requestTask.onChunkReceived((res: { data: ArrayBuffer }) => {
      if (this.closed) return;

      const text = this.decodeChunk(res.data);
      this.buffer += text;

      const messages = this.parseSSE();
      for (const msg of messages) {
        this.dispatch(msg);
      }
    });
  }

  private decodeChunk(data: ArrayBuffer): string {
    // Merge with any incomplete multi-byte sequence from the previous chunk,
    // then decode UTF-8 by hand (WeChat has no TextDecoder in this deployment;
    // decodeURIComponent-style tricks corrupt text when a chunk boundary
    // splits a multi-byte character and mangle literal "%" characters).
    const bytes = new Uint8Array(data);
    const merged = new Uint8Array(this.pendingBytes.length + bytes.length);
    merged.set(this.pendingBytes, 0);
    merged.set(bytes, this.pendingBytes.length);

    let str = "";
    let i = 0;
    while (i < merged.length) {
      const b = merged[i]!;
      if (b < 0x80) {
        // Fast path: single byte
        str += String.fromCharCode(b);
        i++;
        continue;
      }

      let len: number;
      if ((b & 0xe0) === 0xc0) len = 2;
      else if ((b & 0xf0) === 0xe0) len = 3;
      else if ((b & 0xf8) === 0xf0) len = 4;
      else {
        // Invalid leading byte — drop it
        i++;
        continue;
      }

      if (i + len > merged.length) {
        // Sequence split across chunks — keep it for the next chunk
        this.pendingBytes = merged.slice(i);
        break;
      }

      let cp = b & (0x7f >> len);
      let valid = true;
      for (let j = 1; j < len; j++) {
        const cb = merged[i + j]!;
        if ((cb & 0xc0) !== 0x80) { valid = false; break; }
        cp = (cp << 6) | (cb & 0x3f);
      }

      if (valid) {
        str += String.fromCodePoint(cp);
      } else {
        // Invalid continuation — keep the leading byte so at least it isn't lost
        str += String.fromCharCode(b);
      }
      i += len;
    }

    if (i >= merged.length) this.pendingBytes = new Uint8Array(0);
    return str;
  }

  private parseSSE(): SSEMessage[] {
    const messages: SSEMessage[] = [];
    const parts = this.buffer.split("\n\n");
    this.buffer = parts.pop() || "";

    for (const block of parts) {
      const trimmed = block.trim();
      if (!trimmed) continue;

      const dataLine = trimmed.split("\n")
        .filter(l => l.startsWith("data:"))
        .map(l => l.slice(5).trim())
        .join("");

      if (dataLine === "[DONE]") {
        messages.push({ type: "done" });
        continue;
      }

      try {
        const parsed = JSON.parse(dataLine) as SSEMessage;
        messages.push(parsed);
      } catch {
        // Skip unparseable chunks
      }
    }

    return messages;
  }

  private dispatch(msg: SSEMessage): void {
    switch (msg.type) {
      case "start":
        this.callbacks.onStart?.(msg.turnId ?? "");
        break;
      case "narrative_delta":
        this.callbacks.onNarrativeDelta?.(msg.text ?? "");
        break;
      case "narrative_end":
        this.callbacks.onNarrativeEnd?.();
        break;
      case "state_update":
        this.callbacks.onStateUpdate?.(msg.changes ?? {});
        break;
      case "options":
        this.callbacks.onOptions?.(msg.options ?? []);
        break;
      case "chapter_transition":
        this.callbacks.onChapterTransition?.(msg.chapter ?? "", msg.title);
        break;
      case "ending":
        this.callbacks.onEnding?.(msg.endingId ?? "", msg.name ?? "", msg.isGood ?? false);
        break;
      case "event":
        this.callbacks.onEvent?.(msg.eventId ?? "", msg.name ?? "", msg.narrative ?? "", msg.choices ?? []);
        break;
      case "done":
        this.callbacks.onDone?.();
        break;
    }
  }

  close(): void {
    this.closed = true;
    this.requestTask?.abort();
    this.requestTask = null;
    this.buffer = "";
    this.pendingBytes = new Uint8Array(0);
  }
}
