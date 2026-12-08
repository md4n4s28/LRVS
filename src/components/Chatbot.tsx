"use client";

import React, { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bot,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Minus,
  RotateCcw,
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
  actionUrl?: string;
  actionLabel?: string;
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
  text: "",
  timestamp: new Date().toISOString(),
};

const QUICK_PROMPTS_EN = [
  "Total parcels",
  "Verified fields",
  "Download passbook?",
  "Best Rabi crops?",
  "Boundary overlap?",
  "Rakesh Kumar",
];

const QUICK_PROMPTS_HI = [
  "कुल खेत",
  "सत्यापित खेत",
  "पासबुक डाउनलोड?",
  "रबी की फसलें?",
  "सीमा विवाद जांच?",
  "Rakesh Kumar",
];

export default function Chatbot() {
  const { locale, t } = useLanguage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ExtendedChatMessage[]>([WELCOME_MSG]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const voiceSupported = useSyncExternalStore(
    () => () => {},
    () => {
      const win = window as unknown as {
        SpeechRecognition?: unknown;
        webkitSpeechRecognition?: unknown;
      };
      return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
    },
    () => false
  );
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
    }
  }, [locale]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => inputRef.current?.focus(), 120);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;

    const userSeq = ++msgCounterRef.current;
    const userMsg: ExtendedChatMessage = {
      id: `user-${userSeq}`,
      sender: "user",
      text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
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
        actionUrl?: string;
        actionLabel?: string;
      };
      const botSeq = ++msgCounterRef.current;
      const botMsg: ExtendedChatMessage = {
        id: `bot-${botSeq}`,
        sender: "bot",
        text: data.success
          ? data.reply || "Done."
          : locale === "hi"
            ? "क्षमा करें, अभी उत्तर प्राप्त नहीं हो सका। कृपया पुनः प्रयास करें।"
            : "Sorry, could not process that request right now. Please try again.",
        timestamp: new Date().toISOString(),
        matchedIds: data.matchedIds,
        matches: data.matches,
        actionUrl: data.actionUrl,
        actionLabel: data.actionLabel,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch {
      const errSeq = ++msgCounterRef.current;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${errSeq}`,
          sender: "bot",
          text:
            locale === "hi"
              ? "सर्वर से संपर्क नहीं हो पा रहा है। कृपया अपना इंटरनेट कनेक्शन जांचें।"
              : "Unable to reach the portal right now. Please check your connection.",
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

  const handleReset = () => {
    setMessages([
      {
        ...WELCOME_MSG,
        timestamp: new Date().toISOString(),
      },
    ]);
    setInput("");
  };

  const prompts = locale === "hi" ? QUICK_PROMPTS_HI : QUICK_PROMPTS_EN;

  return (
    <div className="print:hidden">
      {open && (
        <div
          className="chat-enter fixed bottom-24 right-4 z-50 flex h-[560px] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#DFD5C7] bg-[#FAF7F2] shadow-2xl sm:right-6 sm:w-[420px]"
          role="dialog"
          aria-label="Bhoomi Sahayak Assistant"
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-gradient-to-r from-[#0E3150] to-[#17466E] px-4 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/25">
                <Bot className="h-4.5 w-4.5 text-amber-300" />
              </div>
              <div>
                <h3 className="text-sm font-bold leading-tight">{t("chatTitle")}</h3>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {t("chatSubtitle")}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title={locale === "hi" ? "नई बातचीत शुरू करें" : "Reset conversation"}
                aria-label="Reset chat"
                className="cursor-pointer rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="Minimize chat"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Starter Q&A Chips */}
          <div className="border-b border-[#E5DDD3] bg-white px-3.5 py-2.5">
            <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#8B4513]">
              <Sparkles className="h-3 w-3" />
              <span>{locale === "hi" ? "त्वरित प्रश्न" : "Quick Questions"}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {prompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="cursor-pointer rounded-full border border-[#DFD5C7] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#723814] transition-colors hover:border-[#8B4513]/50 hover:bg-[#EFE4D6]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Messages */}
          <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto bg-[#FCFBF9] px-4 py-4">
            {messages.map((msg) => {
              const isBot = msg.sender === "bot";
              const displayText = msg.id === "welcome" ? t("chatWelcome") : msg.text;
              return (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 ${isBot ? "flex-row" : "flex-row-reverse"}`}
                >
                  {isBot && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DFD5C7] bg-[#FAF6F0]">
                      <Bot className="h-4 w-4 text-[#8B4513]" />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-2xs ${
                      isBot
                        ? "rounded-tl-sm border border-[#E5DDD3] bg-white text-stone-800"
                        : "rounded-tr-sm bg-[#8B4513] text-white"
                    }`}
                  >
                    <p className="whitespace-pre-wrap text-xs leading-relaxed sm:text-[13px]">
                      {displayText}
                    </p>

                    {isBot && msg.matches && msg.matches.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-t border-[#EFE8DF] pt-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                          {t("chatRankedHeader")}
                        </p>
                        {msg.matches.map((m) => (
                          <div
                            key={m.polygon_id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DDD3] bg-[#FAF7F2] px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpen(false);
                                  router.push(
                                    `/map-view?parcel=${encodeURIComponent(m.polygon_id)}`
                                  );
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 font-mono font-bold text-[#0E3150] hover:text-[#8B4513] hover:underline"
                              >
                                <MapPin className="h-3 w-3 text-[#8B4513]" />
                                {m.polygon_id}
                              </button>
                              {m.reasons.length > 0 && (
                                <p className="truncate text-[10px] text-stone-500">
                                  {m.reasons.join(" · ")}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setOpen(false);
                                router.push(
                                  `/map-view?parcel=${encodeURIComponent(m.polygon_id)}`
                                );
                              }}
                              className="shrink-0 cursor-pointer rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-[#8B4513] ring-1 ring-[#DFD5C7] hover:bg-[#8B4513] hover:text-white"
                            >
                              {locale === "hi" ? "मानचित्र" : "Open"}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {isBot && msg.actionUrl && msg.actionLabel && (
                      <div className="mt-2.5 border-t border-[#EFE8DF] pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            router.push(msg.actionUrl!);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0E3150] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#16426B]"
                        >
                          <span>{msg.actionLabel}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    <p
                      className={`mt-1.5 text-[10px] ${
                        isBot ? "text-stone-400" : "text-amber-100/90"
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
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DFD5C7] bg-[#FAF6F0]">
                  <Bot className="h-4 w-4 text-[#8B4513]" />
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-[#E5DDD3] bg-white px-4 py-3">
                  <div className="flex items-center gap-1">
                    <span className="typing-dot h-2 w-2 rounded-full bg-[#8B4513]/70" />
                    <span className="typing-dot h-2 w-2 rounded-full bg-[#8B4513]/70" />
                    <span className="typing-dot h-2 w-2 rounded-full bg-[#8B4513]/70" />
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <div className="border-t border-[#E5DDD3] bg-white px-3.5 py-3">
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
                className="flex-1 rounded-xl border border-[#D6CEC2] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-[#8B4513] focus:bg-white"
              />
              {voiceSupported && (
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label={listening ? "Stop listening" : "Start voice input"}
                  className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                    listening
                      ? "border-red-200 bg-red-100 text-red-600 hover:bg-red-200"
                      : "border-[#DFD5C7] bg-[#FAF6F0] text-[#723814] hover:bg-[#F3EAE0]"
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
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#8B4513] text-white transition-colors hover:bg-[#723814] disabled:cursor-not-allowed disabled:bg-stone-300"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-center text-[10px] text-stone-400">
              {t("chatFooter")}
            </p>
          </div>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close chat assistant" : "Open chat assistant"}
        aria-expanded={open}
        className={`fixed bottom-6 right-6 z-50 flex cursor-pointer items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold shadow-xl transition-all hover:scale-[1.03] ${
          open
            ? "bg-[#0E3150] text-white"
            : "bg-[#8B4513] text-white hover:bg-[#723814]"
        }`}
      >
        {open ? (
          <X className="h-5 w-5" />
        ) : (
          <>
            <MessageCircle className="h-5 w-5" />
            <span className="hidden sm:inline">
              {locale === "hi" ? "भूमि सहायक" : "Bhoomi Sahayak"}
            </span>
          </>
        )}
      </button>
    </div>
  );
}
