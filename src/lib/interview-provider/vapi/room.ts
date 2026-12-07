import type { RoomConnection, RoomEvents } from "../types";

export function createVapiRoom(events: RoomEvents): RoomConnection {
  let client: InstanceType<typeof import("@vapi-ai/web")["default"]> | null = null;
  let stopped = false;
  let connected = false;
  let assistantPreview: string | null = null;

  return {
    async start({ token, assistantId, variableValues }) {
      const { default: Vapi } = await import("@vapi-ai/web");
      if (stopped) return;
      const vapi = new Vapi(token);
      client = vapi;
      vapi.on("call-start", () => {
        if (stopped) return;
        connected = true;
        events.connected();
      });
      vapi.on("call-end", () => {
        if (stopped) return;
        if (connected) events.ended();
        else events.error();
      });
      vapi.on("speech-start", () => events.interviewerSpeaking(true));
      vapi.on("speech-end", () => events.interviewerSpeaking(false));
      vapi.on("error", () => {
        if (!stopped) events.error();
      });
      vapi.on("message", (message) => {
        if (stopped) return;
        if (message.type === "assistant.speechStarted" && typeof message.text === "string" && message.text.trim()) {
          assistantPreview = message.text;
          events.caption({ speaker: "INTERVIEWER", text: message.text, final: false });
        } else if (message.type === "user-interrupted" && assistantPreview) {
          assistantPreview = null;
          events.caption({ speaker: "INTERVIEWER", text: "", final: false });
        } else if (message.type === "transcript" && typeof message.transcript === "string" &&
            (message.role === "assistant" || message.role === "user")) {
          const final = message.transcriptType === "final";
          if (message.role === "assistant" && final) assistantPreview = null;
          events.caption({
            speaker: message.role === "assistant" ? "INTERVIEWER" : "CANDIDATE",
            text: message.transcript, final,
          });
        }
      });
      const call = await vapi.start(assistantId, { variableValues });
      if (stopped) await vapi.stop();
      else if (!call && !connected) events.error();
    },
    stop() {
      stopped = true;
      if (!client) return;
      client.removeAllListeners();
      void client.stop().catch(() => {});
      client = null;
    },
    setMuted(muted) {
      client?.setMuted(muted);
    },
  };
}
