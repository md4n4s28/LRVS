"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Minus,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import type { ChatMessage } from "@/types/polygon";

interface RagMatchMeta {
  polygon_id: string;
  score: number;
  reasons: string[];
}

interface ExtendedChatMessage extends ChatMessage {
  matches?: RagMatchMeta[];
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const WELCOME_MSG: ExtendedChatMessage = {
  id: "welcome",
  sender: "bot",
  text:
    'नमस्ते! मैं आपका भूमि सहायक हूँ।\n\nHello! I am your Land Assistant powered by weighted Supabase RAG. Ask me about:\n• Total & verified field polygons\n• Owner lookups (e.g. "Rakesh Kumar")\n• Specific IDs (e.g. "field_000000000")\n• Confidence scores & status',
  timestamp: new Date().toISOString(),
};

const QUICK_PROMPTS_EN = [
  "Total polygons",
  "Verified fields",
  "Rakesh Kumar",
  "Highest confidence",
];

const QUICK_PROMPTS_HI = [
  "Total polygons",
  "satyapit khet",
  "Rakesh Kumar",
  "Highest confidence",
];

export default function Chatbot() {
  const { locale, t } = useLanguage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ExtendedChatMessage[]>([WELCOME_MSG]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const reactId = useId();
  const sessionId = `session-${reactId}`;
  const msgCounterRef = useRef(0);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      const recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = locale === "hi" ? "hi-IN" : "en-IN";
      recognition.onresult = (event) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInput(transcript);
      };
      recognition.onerror = () => setListening(false);
      recognition.onend = () => setListening(false);
      recognitionRef.current = recognition;
      queueMicrotask(() => setVoiceSupported(true));
    }
  }, [locale]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [open]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    const seq = ++msgCounterRef.current;
    const userMsg: ExtendedChatMessage = {
      id: `user-${seq}`,
      sender: "user",
      text,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, sessionId, locale }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        reply?: string;
        matchedIds?: string[];
        matches?: RagMatchMeta[];
      };
      const botSeq = ++msgCounterRef.current;
      const botMsg: ExtendedChatMessage = {
        id: `bot-${botSeq}`,
        sender: "bot",
        text: data.success
          ? data.reply || "Done."
          : "Sorry, an error occurred. Please try again.",
        timestamp: new Date().toISOString(),
        matchedIds: data.matchedIds,
        matches: data.matches,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      const errSeq = ++msgCounterRef.current;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${errSeq}`,
          sender: "bot",
          text: "⚠️ Unable to reach the server. Please check your connection.",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    if (!recognitionRef.current) return;
    if (listening) {
      recognitionRef.current.stop();
      setListening(false);
    } else {
      try {
        setInput("");
        recognitionRef.current.start();
        setListening(true);
      } catch {
        setListening(false);
      }
    }
  };

  const prompts = locale === "hi" ? QUICK_PROMPTS_HI : QUICK_PROMPTS_EN;

  return (
    <div className="print:hidden">
      {open && (
        <div
          className="chat-enter fixed bottom-24 right-4 sm:right-6 z-50 flex h-[540px] w-[calc(100vw-2rem)] sm:w-[410px] flex-col rounded-2xl border border-gray-200 bg-white shadow-2xl overflow-hidden"
          role="dialog"
          aria-label="Land Assistant Chat"
        >
          <div className="flex items-center justify-between bg-navy-900 px-4 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gov-green-500/20 ring-1 ring-gov-green-400/30">
                <Sparkles className="h-4 w-4 text-gov-green-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold leading-tight">{t("chatTitle")}</h3>
                <p className="flex items-center gap-1.5 text-[11px] text-navy-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-gov-green-400" />
                  {t("chatSubtitle")}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-navy-300 hover:bg-white/10 hover:text-white"
                aria-label="Minimize chat"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-navy-300 hover:bg-white/10 hover:text-white"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="custom-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-gray-100 bg-gray-50/80 px-3 py-2">
            {prompts.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                className="shrink-0 cursor-pointer rounded-full border border-navy-200 bg-white px-2.5 py-1 text-[11px] font-medium text-navy-700 transition-colors hover:bg-navy-50"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.map((msg) => {
              const isBot = msg.sender === "bot";
              return (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 ${isBot ? "flex-row" : "flex-row-reverse"}`}
                >
                  {isBot && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-100">
                      <Bot className="h-4 w-4 text-navy-700" />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                      isBot
                        ? "rounded-tl-sm bg-gray-100 text-gray-800"
                        : "rounded-tr-sm bg-navy-700 text-white"
                    }`}
                  >
                    <p className="whitespace-pre-wrap text-xs leading-relaxed sm:text-sm">
                      {msg.text}
                    </p>

                    {isBot && msg.matches && msg.matches.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-t border-gray-200/80 pt-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                          Weighted RAG Ranking
                        </p>
                        {msg.matches.map((m) => (
                          <div
                            key={m.polygon_id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[10px]"
                          >
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpen(false);
                                  router.push(
                                    `/map-view?parcel=${encodeURIComponent(
                                      m.polygon_id
                                    )}`
                                  );
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 font-mono font-bold text-navy-700 hover:underline"
                              >
                                <MapPin className="h-2.5 w-2.5 text-gov-green-600" />
                                {m.polygon_id}
                              </button>
                              <p className="truncate text-[9px] text-gray-500">
                                {m.reasons.join(" + ")}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-gov-green-50 px-2 py-0.5 font-mono font-bold text-gov-green-700">
                              {m.score}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <p
                      className={`mt-1 text-[10px] ${
                        isBot ? "text-gray-400" : "text-navy-200"
                      }`}
                    >
                      {new Date(msg.timestamp).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-100">
                  <Bot className="h-4 w-4 text-navy-700" />
                </div>
                <div className="rounded-2xl rounded-tl-sm bg-gray-100 px-4 py-3">
                  <div className="flex items-center gap-1">
                    <span className="typing-dot h-2 w-2 rounded-full bg-gray-400" />
                    <span className="typing-dot h-2 w-2 rounded-full bg-gray-400" />
                    <span className="typing-dot h-2 w-2 rounded-full bg-gray-400" />
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-gray-200 bg-white px-3.5 py-3">
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={t("chatPlaceholder")}
                disabled={loading}
                aria-label="Chat message input"
                className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder-gray-400 outline-none focus:border-navy-500 focus:bg-white"
              />
              {voiceSupported && (
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label={listening ? "Stop listening" : "Start voice input"}
                  className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-colors ${
                    listening
                      ? "bg-red-100 text-red-600 hover:bg-red-200"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {listening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={!input.trim() || loading}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-navy-700 text-white transition-colors hover:bg-navy-800 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-center text-[10px] text-gray-400">
              {t("chatFooter")}
            </p>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close chat assistant" : "Open chat assistant"}
        aria-expanded={open}
        className={`fixed bottom-6 right-6 z-50 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full shadow-xl transition-all hover:scale-105 active:scale-95 ${
          open ? "bg-gray-800 text-white" : "bg-navy-700 text-white"
        }`}
      >
        {open ? (
          <X className="h-6 w-6" />
        ) : (
          <>
            <MessageCircle className="h-6 w-6" />
            <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gov-green-400 opacity-75" />
              <span className="relative inline-flex h-4 w-4 rounded-full border-2 border-white bg-gov-green-500" />
            </span>
          </>
        )}
      </button>
    </div>
  );
}
