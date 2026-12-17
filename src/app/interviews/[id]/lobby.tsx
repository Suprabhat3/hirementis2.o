"use client";

import { useRouter } from "next/navigation";
import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { useActionState, useEffect, useRef, useState } from "react";

import { CameraPreview } from "@/components/interview/camera-preview";
import { HEADLINE } from "@/components/app/headline";
import { HowItWorks, InterviewColumns, InterviewTips } from "@/components/interview/interview-rail";
import { InterviewerTile } from "@/components/interview/interviewer-tile";
import { MicCheck, stopMedia } from "@/components/interview/mic-check";
import { AutoRefresh } from "@/components/roadmap/auto-refresh";
import { Icon } from "@/components/ui/icon";
import type { Caption, RoomConnection } from "@/lib/interview-provider/types";
import { createVapiRoom } from "@/lib/interview-provider/vapi/room";
import { cancelInterview, startInterview } from "@/modules/interviews/actions";
import { interviewTypeLabel, MAX_CONNECT_ATTEMPTS } from "@/modules/interviews/config";

import { InterviewRoom } from "./room";

type Phase = "lobby" | "connecting" | "live" | "saving";

export function CancelInterviewForm({ id, disabled = false }: { id: string; disabled?: boolean }) {
  const [error, action, pending] = useActionState<{ error: string } | null>(cancelInterview.bind(null, id), null);
  return (
    <form action={action}>
      <button type="submit" className="btn btn-clay" disabled={disabled || pending}>
        {pending ? "Cancelling…" : "Cancel and get my credit back"}
      </button>
      {error?.error ? <ErrorText className="mt-2">{error.error}</ErrorText> : null}
    </form>
  );
}

/** An error on a light surface: Copper Ink text with an alert icon (DESIGN.md, Inputs / Error). */
function ErrorText({ children, className = "" }: { children: string; className?: string }) {
  return (
    <p role="alert" className={`flex items-start gap-2 text-sm text-copper-ink ${className}`}>
      <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

/** Takes focus on mount so keyboard and screen reader users aren't stranded when the call view unmounts. */
function SavingScreen({ durationMin, connectionLost }: { durationMin: number; connectionLost: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <InterviewColumns railLabel="Where this interview is" rail={<HowItWorks current={4} />}>
      <section className="rounded-paper bg-paper p-6 shadow-paper sm:p-8" role="status">
        <h1 ref={heading} tabIndex={-1} className="text-title leading-snug font-bold text-ink outline-none">
          {connectionLost ? "Connection lost — saving your interview" : "Saving your interview"}
        </h1>
        <p className="mt-2 text-ink-2">Your transcript will appear here once it’s ready, then we write your report.</p>
        <AutoRefresh giveUpMs={(durationMin + 25) * 60_000} stalledMessage="Saving is taking longer than usual. Refresh to check again." />
      </section>
    </InterviewColumns>
  );
}

/**
 * `callPending` is true while a one-time call token is outstanding. When a call
 * the candidate never spoke in is sent back to the lobby, the server clears the
 * token, and a lobby still showing "Saving" returns to setup once a refresh
 * shows its attempt counted.
 */
export function InterviewLobby({ id, type, focus, durationMin, attempts, callPending }: {
  id: string; type: string; focus: string | null; durationMin: number; attempts: number; callPending: boolean;
}) {
  const router = useRouter();
  const phaseRef = useRef<Phase>("lobby");
  const [phase, setPhase] = useState<Phase>("lobby");
  const connection = useRef<RoomConnection | null>(null);
  const [liveStarted, setLiveStarted] = useState(0);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [cameraPending, setCameraPending] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const camera = useRef<MediaStream | null>(null);
  const cameraRequest = useRef(0);
  const [speaking, setSpeaking] = useState(false);
  const lastSpeaking = useRef(false);
  const [take, setTake] = useState<1 | 2>(2);
  const [final, setFinal] = useState<Caption | null>(null);
  const [partial, setPartial] = useState<Caption | null>(null);
  const failureTimer = useRef<number | null>(null);
  const [connectionLost, setConnectionLost] = useState(false);

  useEffect(() => {
    function cleanUp() {
      cameraRequest.current++;
      connection.current?.stop();
      connection.current = null;
      stopMedia(camera.current);
      camera.current = null;
      if (failureTimer.current !== null) window.clearTimeout(failureTimer.current);
    }
    window.addEventListener("pagehide", cleanUp);
    return () => {
      window.removeEventListener("pagehide", cleanUp);
      cleanUp();
    };
  }, []);

  function moveTo(value: Phase) {
    phaseRef.current = value;
    setPhase(value);
  }

  // This page only renders the lobby while the session is READY. Once the server
  // has counted our attempt and cleared its token, the call went back to the lobby.
  const [attemptsBefore, setAttemptsBefore] = useState(attempts);
  if (phase === "saving" && !callPending && attempts > attemptsBefore) {
    setAttemptsBefore(attempts);
    setPhase("lobby");
  }
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  async function toggleCamera() {
    setCameraError("");
    if (camera.current) {
      stopMedia(camera.current);
      camera.current = null;
      setStream(null);
      return;
    }
    const request = ++cameraRequest.current;
    setCameraPending(true);
    try {
      const preview = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      if (request !== cameraRequest.current) return stopMedia(preview);
      camera.current = preview;
      setStream(preview);
    } catch {
      if (request === cameraRequest.current) setCameraError("Couldn’t access your camera. You can still use voice.");
    } finally {
      if (request === cameraRequest.current) setCameraPending(false);
    }
  }

  function stopConnection() {
    connection.current?.stop();
    connection.current = null;
    if (failureTimer.current !== null) window.clearTimeout(failureTimer.current);
    failureTimer.current = null;
  }

  function saveCall() {
    if (phaseRef.current !== "live") return;
    moveTo("saving");
    stopConnection();
    stopMedia(camera.current);
    camera.current = null;
    setStream(null);
    router.refresh();
  }

  async function connect() {
    if (!consent || cameraPending || phaseRef.current !== "lobby") return;
    setError("");
    setConnectionLost(false);
    setAttemptsBefore(attempts);
    moveTo("connecting");
    const currentRequest = cameraRequest.current;
    const active = () => phaseRef.current === "connecting" && currentRequest === cameraRequest.current;

    function connectionFailed(message: string) {
      if (!active()) return;
      stopConnection();
      moveTo("lobby");
      setError(message);
      router.refresh();
    }

    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      stopMedia(mic);
    } catch {
      connectionFailed("Microphone access is required. Allow it in your browser and try again.");
      return;
    }
    if (!active()) return;

    try {
      const result = await startInterview(id, consent);
      if (!active()) return;
      if (!result.config) return connectionFailed(result.error);
      const room = createVapiRoom({
        connected() {
          if (!active()) return;
          if (failureTimer.current !== null) window.clearTimeout(failureTimer.current);
          setLiveStarted(Date.now());
          moveTo("live");
        },
        ended: saveCall,
        interviewerSpeaking(value) {
          if (value && !lastSpeaking.current) setTake((previous) => previous === 1 ? 2 : 1);
          lastSpeaking.current = value;
          setSpeaking(value);
        },
        caption(line) {
          if (line.final) {
            setFinal(line);
            setPartial((previous) => previous?.speaker === line.speaker ? null : previous);
          } else {
            setPartial(line.text ? line : null);
          }
        },
        error() {
          if (phaseRef.current === "live") {
            setConnectionLost(true);
            saveCall();
          }
          else connectionFailed("The call couldn’t connect. Check your microphone and connection, then try again.");
        },
      });
      connection.current = room;
      failureTimer.current = window.setTimeout(() => connectionFailed("The call timed out while connecting. Try again."), 30_000);
      await room.start(result.config);
    } catch {
      connectionFailed("The call couldn’t connect. Try again.");
    }
  }

  if (phase === "live") return (
    <InterviewRoom durationMin={durationMin} startedAt={liveStarted} speaking={speaking} take={take} stream={stream}
      final={final} partial={partial} onMute={(value) => connection.current?.setMuted(value)} onEnd={saveCall} />
  );
  if (phase === "saving") return <SavingScreen durationMin={durationMin} connectionLost={connectionLost} />;

  const connecting = phase === "connecting";
  return (
    <div className="mt-6 grid w-full items-start gap-8 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,380px)] min-[980px]:gap-12">
      <div className="flex min-w-0 flex-col gap-6">
        <div>
          <h1 className={HEADLINE}>Interview lobby</h1>
          <p className="mt-3 text-strong wrap-anywhere text-ink-2">{interviewTypeLabel(type)} · {durationMin} minutes{focus ? ` · ${focus}` : ""}</p>
        </div>
        <InterviewerTile speaking={false} take={1} animate={false} />
        <div className="hidden min-[980px]:block"><InterviewTips /></div>
      </div>
      <section aria-labelledby="setup-heading" className="flex flex-col gap-4 rounded-paper bg-paper p-5 shadow-paper sm:p-6 min-[980px]:sticky min-[980px]:top-8">
        <h2 id="setup-heading" className="text-heading leading-snug font-bold text-ink">Check your setup</h2>
        <MicCheck disabled={connecting} />
        <div className="space-y-2">
          <CameraPreview stream={stream} />
          <button type="button" className="btn btn-clay" onClick={toggleCamera} disabled={connecting || cameraPending}>
            {cameraPending ? "Opening camera…" : stream ? "Turn camera off" : "Preview camera"}
          </button>
          {cameraError ? <p role="status" className="text-sm text-ink-2">{cameraError}</p> : null}
        </div>
        <p className="border-t border-line pt-4 text-sm text-ink-2">Start within 2 hours. Your camera preview is optional and stays on this device.</p>
        {attempts > 0 ? (
          <p className="text-sm text-ink-2">
            {attempts} of {MAX_CONNECT_ATTEMPTS} connection attempts used. A call where you don’t speak isn’t counted.
          </p>
        ) : null}
        <label className="flex items-start gap-2 text-sm font-semibold text-ink">
          <input className="mt-0.5 size-4 shrink-0 accent-pine" type="checkbox" checked={consent} disabled={connecting}
            onChange={(event) => setConsent(event.target.checked)} />
          I agree to have my interview audio recorded and transcribed.
        </label>
        {/* aria-disabled rather than disabled, so focus stays on the button while it connects. */}
        <button type="button" onClick={connect} aria-disabled={!consent || connecting || cameraPending} aria-busy={connecting}
          className={`btn btn-pine self-start ${!connecting && (!consent || cameraPending) ? "bg-ground text-ink-3 shadow-clay-press" : ""}`}>
          {connecting ? "Connecting…" : error ? "Try again" : "Start interview"}
        </button>
        <p role="status" className="sr-only">{connecting ? "Connecting to your interviewer…" : ""}</p>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <CancelInterviewForm id={id} disabled={connecting} />
      </section>
    </div>
  );
}
