import { useEffect, useMemo, useRef, useState } from "react";
import {
  Menu, SquarePen, Plus, Mic, ArrowUp, ChevronDown, Check, Search,
  Sparkles, PenLine, Lightbulb, CalendarRange, Code2, Globe, ImagePlus,
  Brain, X, Copy, ThumbsUp, RotateCcw, Trash2, Moon, Sun, Droplets,
  MessageCircle, Square, ChevronRight,
} from "lucide-react";
import "./index.css";

type Msg = { id: number; role: "user" | "sara"; text: string; thought?: string; liked?: boolean };
type Session = { id: number; title: string; messages: Msg[] };
type Model = "fast" | "thinking";

let uid = 1;
const nextId = () => uid++;

const SUGGESTIONS = [
  { icon: PenLine, label: "Write something", prompt: "Help me write a short, warm thank-you note" },
  { icon: Lightbulb, label: "Explain simply", prompt: "Explain how rainbows form, simply" },
  { icon: CalendarRange, label: "Plan my day", prompt: "Plan a calm, productive day for me" },
  { icon: Code2, label: "Help me code", prompt: "Show me a tiny JavaScript function that reverses a string" },
];

function arithmetic(q: string): string | null {
  const m = q.replace(/,/g, "").match(/(-?\d+(?:\.\d+)?)\s*([+\-*/x×])\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const a = parseFloat(m[1]), b = parseFloat(m[3]);
  const op = m[2];
  if ((op === "/" ) && b === 0) return "That one divides by zero — undefined, even for me.";
  const r = op === "+" ? a + b : op === "-" ? a - b : op === "/" ? a / b : a * b;
  const pretty = Number.isInteger(r) ? String(r) : String(Math.round(r * 10000) / 10000);
  return `**${m[1]} ${op === "x" || op === "×" ? "×" : op} ${m[3]} = ${pretty}**\n\nAnything else you'd like worked out?`;
}

function replyFor(raw: string, tools: string[], variant = 0): { text: string; thought: string } {
  const q = raw.trim();
  const low = q.toLowerCase();
  const thought = `Reading “${q.length > 60 ? q.slice(0, 60) + "…" : q}” — picking the clearest angle, keeping it short, and skipping anything you didn't ask for.`;
  const prefix = tools.includes("search")
    ? "I checked a few sources first. "
    : tools.includes("image")
      ? "Here's how I'd picture it, in words. "
      : "";

  const math = arithmetic(low);
  if (math) return { text: prefix + math, thought };

  if (/^(hi|hello|hey|yo|hola)\b/.test(low))
    return { text: prefix + "Hey. Good to see you.\n\nWhat's on your mind — something to write, plan, understand, or just talk through?", thought };

  if (low.includes("who are you") || low.includes("your name"))
    return { text: prefix + "I'm **Sara** — your assistant in this little glass window.\n\nI can draft, explain, plan, brainstorm, and code. Try **Sara Thinking** up top when you want me to slow down and reason it through.", thought };

  if (low.includes("thank"))
    return { text: prefix + "Anytime. That's literally what I'm here for.\n\nWant to keep going, or start something new with the pencil icon up top?", thought };

  if (low.includes("joke"))
    return { text: prefix + "Why did the smartphone go to therapy?\n\nToo many unresolved notifications.", thought };

  if (low.includes("rainbow"))
    return { text: prefix + "Sunlight looks white, but it's really every colour mixed together.\n\nWhen it passes through a raindrop, the drop bends the light and splits it apart — red bends least, violet bends most. Millions of drops doing that at once paint the arc you see.\n\nThat's why a rainbow always sits opposite the sun.", thought };

  if (/(code|function|javascript|python|bug|program)/.test(low))
    return { text: prefix + "Here's the classic one-liner:\n\n`const reverse = s => [...s].reverse().join(\"\");`\n\n• `[...s]` splits the string into characters (safely, even emoji)\n• `.reverse()` flips the order\n• `.join(\"\")` glues it back together\n\n`reverse(\"sara\")` gives you `\"aras\"`. Want the Python version too?", thought };

  if (/(write|draft|email|note|poem|letter|caption)/.test(low))
    return { text: prefix + "Here's a warm, short draft you can steal:\n\n“Thank you — truly. You didn't have to, and that's exactly why it meant so much. I owe you one, and I plan to pay it back properly.”\n\nWant it funnier, more formal, or for a specific person? Tell me who it's for and I'll tune it.", thought };

  if (/(plan|schedule|day|trip|itinerary|routine|week)/.test(low))
    return { text: prefix + "A calm shape for the day:\n\n• **Morning** — one important thing first, phone face-down until it's done\n• **Midday** — a real break: walk, water, daylight\n• **Afternoon** — batch the small stuff into one hour\n• **Evening** — write tomorrow's top three, then stop\n\nTell me what's actually on your plate and I'll fit this around it.", thought };

  if (/(idea|brainstorm|name for|startup|business)/.test(low))
    return { text: prefix + "Three directions to react to:\n\n• **The tiny version** — the smallest thing that could delight one person this week\n• **The opposite** — whatever everyone else does, flipped\n• **The remix** — two things you already love, combined\n\nWhich one makes you curious? We'll push that one further.", thought };

  if (low.includes("weather"))
    return { text: prefix + "I can't peek outside your window from in here — no live weather feed in this demo.\n\nBut tell me your city and what you're planning, and I'll help you dress and plan around whatever you describe.", thought };

  if (/(explain|what is|how does|why do|why is)/.test(low)) {
    const topic = q.replace(/^(please\s+)?(explain|what is|how does|why do|why is)\s+/i, "").replace(/\?+$/, "");
    return { text: prefix + `Short version of **${topic || "that"}**:\n\nThink of it in three parts — what goes in, what changes, and what comes out. Most confusion lives in the middle step, so that's the one worth slowing down on.\n\nGive me the part that feels fuzzy and I'll unpack just that, with an example.`, thought };
  }

  const openers = [
    `Okay — **${q.length > 70 ? q.slice(0, 70) + "…" : q}**`,
    `Got it. Let's take **${q.length > 70 ? q.slice(0, 70) + "…" : q}** apart.`,
    `On it — **${q.length > 70 ? q.slice(0, 70) + "…" : q}**.`,
  ];
  return {
    text: prefix + `${openers[variant % openers.length]}\n\nHere's my honest take: start with the smallest concrete step, not the whole problem. Once that moves, the rest usually gets clearer on its own.\n\n• **First** — name the outcome in one sentence\n• **Then** — do the 10-minute version of it\n• **After** — tell me what happened and we'll adjust\n\nWant me to go deeper, or make it into a checklist?`,
    thought,
  };
}

function RichText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-2">
      {lines.map((line, i) => {
        if (!line.trim()) return null;
        const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, j) => {
          if (p.startsWith("**")) return <strong key={j} className="font-semibold">{p.slice(2, -2)}</strong>;
          if (p.startsWith("`")) return <code key={j} className="rounded-md bg-[var(--track)] px-1.5 py-0.5 font-mono text-[12.5px]">{p.slice(1, -1)}</code>;
          return <span key={j}>{p}</span>;
        });
        const bullet = line.trimStart().startsWith("•");
        return (
          <p key={i} className={`text-[15px] leading-[1.55] [overflow-wrap:anywhere] ${bullet ? "pl-1" : ""}`}>{parts}</p>
        );
      })}
    </div>
  );
}

export default function App() {
  const [sessions, setSessions] = useState<Session[]>([{ id: nextId(), title: "New chat", messages: [] }]);
  const [activeId, setActiveId] = useState(sessions[0].id);
  const [input, setInput] = useState("");
  const [model, setModel] = useState<Model>("fast");
  const [menuOpen, setMenuOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [tools, setTools] = useState<string[]>([]);
  const [listening, setListening] = useState(false);
  const [dark, setDark] = useState(false);
  const [solid, setSolid] = useState(false);
  const [search, setSearch] = useState("");
  const [streaming, setStreaming] = useState<{ msgId: number; shown: string } | null>(null);
  const [thinkingId, setThinkingId] = useState<number | null>(null);
  const [openThought, setOpenThought] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const active = sessions.find((s) => s.id === activeId) ?? sessions[0];
  const busy = streaming !== null || thinkingId !== null;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [active.messages.length, streaming?.shown, thinkingId, activeId]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(fn, ms);
    timers.current.push(t);
  };

  function streamInto(sessionId: number, msgId: number, full: string) {
    const words = full.split(/(?<=\s)/);
    let i = 0;
    const step = () => {
      i += model === "thinking" ? 2 : 3;
      const shown = words.slice(0, i).join("");
      if (i >= words.length) {
        setSessions((prev) => prev.map((s) => s.id === sessionId
          ? { ...s, messages: s.messages.map((m) => m.id === msgId ? { ...m, text: full } : m) } : s));
        setStreaming(null);
      } else {
        setStreaming({ msgId, shown });
        later(step, model === "thinking" ? 42 : 26);
      }
    };
    setStreaming({ msgId, shown: "" });
    later(step, 60);
  }

  function send(raw?: string) {
    const text = (raw ?? input).trim();
    if (!text || busy) return;
    setInput("");
    setToolsOpen(false);
    setListening(false);
    const sessionId = active.id;
    const userMsg: Msg = { id: nextId(), role: "user", text };
    const saraId = nextId();
    const { text: answer, thought } = replyFor(text, tools);
    setSessions((prev) => prev.map((s) => s.id === sessionId ? {
      ...s,
      title: s.messages.length === 0 ? (text.length > 34 ? text.slice(0, 34) + "…" : text) : s.title,
      messages: [...s.messages, userMsg],
    } : s));

    const begin = () => {
      setThinkingId(null);
      setSessions((prev) => prev.map((s) => s.id === sessionId
        ? { ...s, messages: [...s.messages, { id: saraId, role: "sara", text: "", thought: model === "thinking" ? thought : undefined }] } : s));
      streamInto(sessionId, saraId, answer);
    };
    if (model === "thinking") {
      setThinkingId(saraId);
      later(begin, 1500);
    } else {
      later(begin, 420);
    }
  }

  function regenerate(msg: Msg) {
    if (busy) return;
    const idx = active.messages.findIndex((m) => m.id === msg.id);
    const prevUser = [...active.messages.slice(0, idx)].reverse().find((m) => m.role === "user");
    if (!prevUser) return;
    const { text } = replyFor(prevUser.text, tools, Math.floor(Math.random() * 3) + 1);
    setSessions((prev) => prev.map((s) => s.id === active.id
      ? { ...s, messages: s.messages.map((m) => m.id === msg.id ? { ...m, text: "" } : m) } : s));
    streamInto(active.id, msg.id, text);
  }

  function newChat() {
    if (active.messages.length === 0) { setMenuOpen(false); inputRef.current?.focus(); return; }
    const s: Session = { id: nextId(), title: "New chat", messages: [] };
    setSessions((prev) => [s, ...prev]);
    setActiveId(s.id);
    setMenuOpen(false);
    setModelOpen(false);
  }

  function deleteSession(id: number) {
    setSessions((prev) => {
      const rest = prev.filter((s) => s.id !== id);
      if (rest.length === 0) {
        const fresh: Session = { id: nextId(), title: "New chat", messages: [] };
        setActiveId(fresh.id);
        return [fresh];
      }
      if (id === activeId) setActiveId(rest[0].id);
      return rest;
    });
  }

  function copyMsg(msg: Msg) {
    const ta = document.createElement("textarea");
    ta.value = msg.text.replace(/\*\*/g, "");
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch { /* clipboard unavailable */ }
    document.body.removeChild(ta);
    setCopiedId(msg.id);
    later(() => setCopiedId(null), 1400);
  }

  const toggleTool = (t: string) =>
    setTools((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const history = useMemo(
    () => sessions.filter((s) => s.title.toLowerCase().includes(search.trim().toLowerCase())),
    [sessions, search],
  );

  const toolDefs = [
    { id: "think", icon: Brain, label: "Deep think" },
    { id: "search", icon: Globe, label: "Search web" },
    { id: "image", icon: ImagePlus, label: "Create image" },
  ];

  return (
    <div
      data-safe-area-inset-root
      className="relative h-[100dvh] w-full overflow-x-clip"
      style={{ boxSizing: "border-box", paddingTop: "var(--safe-area-inset-top)", background: "linear-gradient(160deg,#e6ecfb 0%,#f3eafd 55%,#e2f4ee 100%)" }}
    >
      {/* ambient backdrop outside the phone */}
      <div className="blob drift1 left-[6%] top-[10%] hidden h-72 w-72 bg-[#93c5fd]/50 sm:block" aria-hidden />
      <div className="blob drift2 right-[5%] top-[55%] hidden h-80 w-80 bg-[#f9a8d4]/45 sm:block" aria-hidden />
      <div className="blob drift1 bottom-[4%] left-[38%] hidden h-64 w-64 bg-[#a7f3d0]/50 sm:block" aria-hidden />
      <p className="absolute bottom-5 left-6 hidden text-[11px] font-medium tracking-[0.18em] text-[#5b6285]/70 lg:block">SARA · LIQUID GLASS</p>
      <p className="absolute bottom-5 right-6 hidden text-[11px] tracking-[0.18em] text-[#5b6285]/70 lg:block">MINIMAL BY DESIGN</p>

      <div className="relative flex h-full items-center justify-center sm:p-5">
        {/* phone */}
        <div
          className={`phone ${dark ? "dark" : ""} ${solid ? "solid" : ""} relative flex h-full w-full max-w-[402px] flex-col overflow-hidden sm:h-[min(852px,100%)] sm:rounded-[52px] sm:border sm:border-white/70 sm:shadow-[0_40px_90px_rgba(60,70,160,0.35),inset_0_0_0_1px_rgba(255,255,255,0.5)]`}
        >
          <div className="blob drift1 -left-16 top-24 h-52 w-52 bg-[#7aa2ff]/35" aria-hidden />
          <div className="blob drift2 -right-14 top-64 h-48 w-48 bg-[#ff8fc7]/30" aria-hidden />
          <div className="blob drift1 bottom-10 left-16 h-44 w-44 bg-[#6ee7c8]/30" aria-hidden />

          {/* top bar */}
          <header className="relative z-30 flex items-center justify-between px-4 pt-4">
            <button aria-label="Open menu" onClick={() => { setMenuOpen(true); setModelOpen(false); }}
              className="glass glass-btn sheen flex h-9 w-9 items-center justify-center rounded-full">
              <Menu size={16} strokeWidth={1.9} />
            </button>

            <div className="relative">
              <button onClick={() => setModelOpen((v) => !v)} aria-expanded={modelOpen}
                className="glass glass-btn sheen flex items-center gap-1.5 rounded-full py-2 pl-3.5 pr-2.5">
                <span className="text-[13.5px] font-semibold tracking-tight">Sara</span>
                <span className="text-[12px] text-[var(--ink-2)]">{model === "fast" ? "Fast" : "Thinking"}</span>
                <ChevronDown size={13} strokeWidth={2} className={`text-[var(--ink-2)] transition-transform duration-300 ${modelOpen ? "rotate-180" : ""}`} />
              </button>
              {modelOpen && (
                <div className="glass-strong pop-in-top absolute left-1/2 top-[calc(100%+8px)] w-60 -translate-x-1/2 rounded-[26px] p-1.5">
                  {([
                    { id: "fast" as Model, name: "Sara Fast", desc: "Quick, everyday answers" },
                    { id: "thinking" as Model, name: "Sara Thinking", desc: "Slower, reasons it through" },
                  ]).map((m) => (
                    <button key={m.id} onClick={() => { setModel(m.id); setModelOpen(false); }}
                      className="flex w-full items-center gap-2.5 rounded-[20px] px-3 py-2.5 text-left transition hover:bg-[var(--hover)]">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-semibold">{m.name}</span>
                        <span className="block text-[11.5px] text-[var(--ink-2)]">{m.desc}</span>
                      </span>
                      {model === m.id && <Check size={15} strokeWidth={2.4} className="shrink-0 text-[#6a7cff]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button aria-label="New chat" onClick={newChat}
              className="glass glass-btn sheen flex h-9 w-9 items-center justify-center rounded-full">
              <SquarePen size={15} strokeWidth={1.9} />
            </button>
          </header>

          {/* conversation */}
          <div ref={scrollRef} className="no-scrollbar relative z-10 flex-1 overflow-y-auto px-5 pb-40 pt-2">
            {active.messages.length === 0 && !busy ? (
              <div className="flex min-h-full flex-col items-center justify-center pb-6 text-center">
                <div className="orb fade-up flex h-[68px] w-[68px] items-center justify-center rounded-full">
                  <Sparkles size={22} strokeWidth={1.8} className="text-white drop-shadow" />
                </div>
                <h1 className="fade-up mt-6 text-[30px] font-semibold leading-tight tracking-tight" style={{ animationDelay: "60ms" }}>
                  Hi, I&rsquo;m <span className="font-serif-d text-[34px] font-normal italic">Sara</span>
                </h1>
                <p className="fade-up mt-1.5 text-[14px] text-[var(--ink-2)]" style={{ animationDelay: "120ms" }}>
                  Ask anything. I&rsquo;ll keep it simple.
                </p>
                <div className="mt-8 flex w-full max-w-[320px] flex-col gap-2">
                  {SUGGESTIONS.map((s, i) => (
                    <button key={s.label} onClick={() => send(s.prompt)}
                      className="glass glass-btn sheen fade-up flex items-center gap-2.5 rounded-full py-2.5 pl-4 pr-3 text-left"
                      style={{ animationDelay: `${180 + i * 70}ms` }}>
                      <s.icon size={15} strokeWidth={1.9} className="shrink-0 text-[#6a7cff]" />
                      <span className="flex-1 text-[13.5px] font-medium">{s.label}</span>
                      <ChevronRight size={13} className="text-[var(--ink-3)]" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pt-4">
                {active.messages.map((m) =>
                  m.role === "user" ? (
                    <div key={m.id} className="fade-up flex justify-end">
                      <div className="max-w-[82%] rounded-[24px] rounded-br-[8px] px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_6px_20px_rgba(90,100,220,0.16)] backdrop-blur-xl"
                        style={{ background: "var(--bubble)", border: "1px solid var(--bubble-border)" }}>
                        <p className="whitespace-pre-wrap text-[15px] leading-[1.5] [overflow-wrap:anywhere]">{m.text}</p>
                      </div>
                    </div>
                  ) : (
                    <div key={m.id} className="fade-up flex gap-2.5">
                      <div className="orb mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ animation: "none" }}>
                        <Sparkles size={11} className="text-white" />
                      </div>
                      <div className="min-w-0 flex-1 pt-0.5">
                        {m.thought && (
                          <div className="mb-2">
                            <button onClick={() => setOpenThought(openThought === m.id ? null : m.id)}
                              className="flex items-center gap-1 text-[12px] font-medium text-[var(--ink-2)]">
                              <Brain size={12} /> Thought for a moment
                              <ChevronDown size={12} className={`transition-transform duration-300 ${openThought === m.id ? "rotate-180" : ""}`} />
                            </button>
                            {openThought === m.id && (
                              <p className="glass fade-up mt-2 rounded-[18px] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--ink-2)] [overflow-wrap:anywhere]">{m.thought}</p>
                            )}
                          </div>
                        )}
                        <div className={streaming?.msgId === m.id ? "stream-caret" : ""}>
                          <RichText text={streaming?.msgId === m.id ? streaming.shown : m.text} />
                        </div>
                        {streaming?.msgId !== m.id && m.text && (
                          <div className="mt-2.5 flex items-center gap-1">
                            <button aria-label="Copy answer" onClick={() => copyMsg(m)}
                              className="glass-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-2)] hover:bg-[var(--hover)]">
                              {copiedId === m.id ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} strokeWidth={1.9} />}
                            </button>
                            <button aria-label="Like answer" aria-pressed={!!m.liked}
                              onClick={() => setSessions((prev) => prev.map((s) => s.id === active.id
                                ? { ...s, messages: s.messages.map((x) => x.id === m.id ? { ...x, liked: !x.liked } : x) } : s))}
                              className={`glass-btn flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--hover)] ${m.liked ? "text-[#6a7cff]" : "text-[var(--ink-2)]"}`}>
                              <ThumbsUp size={13} strokeWidth={1.9} fill={m.liked ? "currentColor" : "none"} />
                            </button>
                            <button aria-label="Regenerate answer" onClick={() => regenerate(m)}
                              className="glass-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-2)] hover:bg-[var(--hover)]">
                              <RotateCcw size={13} strokeWidth={1.9} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ),
                )}
                {thinkingId !== null && (
                  <div className="fade-up flex items-center gap-2.5">
                    <div className="orb flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ animation: "none" }}>
                      <Sparkles size={11} className="text-white" />
                    </div>
                    <span className="shimmer-text text-[13.5px] font-medium">Thinking…</span>
                  </div>
                )}
                {busy && thinkingId === null && streaming && streaming.shown === "" && (
                  <div className="flex items-center gap-1 pl-9" aria-label="Sara is typing">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="tdot h-1.5 w-1.5 rounded-full bg-[#8a7cff]" style={{ animationDelay: `${i * 160}ms` }} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* tools popover */}
          {toolsOpen && (
            <div className="glass-strong pop-in absolute bottom-[104px] left-4 z-40 w-52 rounded-[26px] p-1.5">
              {toolDefs.map((t) => {
                const on = tools.includes(t.id);
                return (
                  <button key={t.id} onClick={() => toggleTool(t.id)} aria-pressed={on}
                    className="flex w-full items-center gap-2.5 rounded-[20px] px-3 py-2.5 text-left transition hover:bg-[var(--hover)]">
                    <t.icon size={15} strokeWidth={1.9} className={on ? "text-[#6a7cff]" : "text-[var(--ink-2)]"} />
                    <span className="flex-1 text-[13.5px] font-medium">{t.label}</span>
                    <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors duration-300 ${on ? "bg-[#6a7cff]" : "bg-[var(--track)]"}`}>
                      <span className={`h-4 w-4 rounded-full bg-white shadow transition-transform duration-300 ${on ? "translate-x-4" : ""}`} />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* composer */}
          <div className="absolute inset-x-3 bottom-3 z-30">
            {tools.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5 px-2">
                {toolDefs.filter((t) => tools.includes(t.id)).map((t) => (
                  <button key={t.id} onClick={() => toggleTool(t.id)}
                    className="glass pop-in flex items-center gap-1.5 rounded-full py-1 pl-2.5 pr-2 text-[11.5px] font-medium text-[#5a68e8]">
                    <t.icon size={12} /> {t.label} <X size={11} className="text-[var(--ink-3)]" />
                  </button>
                ))}
              </div>
            )}
            <div className="glass-strong sheen rounded-[30px] px-2 py-2">
              {listening ? (
                <div className="flex items-center gap-3 px-2 py-1.5">
                  <span className="flex h-6 items-center gap-[3px]" aria-hidden>
                    {[14, 22, 10, 24, 16, 20, 12].map((h, i) => (
                      <span key={i} className="wave-bar w-[3px] rounded-full bg-gradient-to-t from-[#7aa2ff] to-[#ff8fc7]"
                        style={{ height: h, animationDelay: `${i * 110}ms` }} />
                    ))}
                  </span>
                  <span className="flex-1 text-[13.5px] text-[var(--ink-2)]">Listening… tap stop when you&rsquo;re done</span>
                  <button aria-label="Stop listening" onClick={() => { setListening(false); inputRef.current?.focus(); }}
                    className="glass-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#191c2c] text-white dark:bg-white">
                    <Square size={12} fill="currentColor" />
                  </button>
                </div>
              ) : (
                <>
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                    rows={1}
                    placeholder="Ask Sara anything…"
                    aria-label="Message Sara"
                    className="max-h-28 w-full resize-none bg-transparent px-3 pb-1 pt-2 text-[15px] leading-snug [overflow-wrap:anywhere]"
                  />
                  <div className="flex items-center gap-1.5">
                    <button aria-label="More tools" aria-expanded={toolsOpen} onClick={() => setToolsOpen((v) => !v)}
                      className={`glass glass-btn flex h-9 w-9 items-center justify-center rounded-full ${toolsOpen ? "rotate-45" : ""} transition-transform duration-300`}>
                      <Plus size={16} strokeWidth={2} />
                    </button>
                    <button onClick={() => { if (model !== "thinking") setModel("thinking"); else setModel("fast"); }}
                      aria-pressed={model === "thinking"}
                      className={`glass glass-btn flex items-center gap-1.5 rounded-full px-3 py-2 text-[12px] font-medium ${model === "thinking" ? "text-[#5a68e8]" : "text-[var(--ink-2)]"}`}>
                      <Brain size={13} strokeWidth={1.9} /> Think
                    </button>
                    <span className="flex-1" />
                    {input.trim() ? (
                      <button aria-label="Send message" onClick={() => send()} disabled={busy}
                        className="glass-btn pop-in flex h-9 w-9 items-center justify-center rounded-full text-white shadow-[0_8px_20px_rgba(106,124,255,0.45),inset_0_1px_0_rgba(255,255,255,0.6)] disabled:opacity-50"
                        style={{ background: "linear-gradient(140deg,#7aa2ff,#a678ff 60%,#ff8fc7)" }}>
                        <ArrowUp size={16} strokeWidth={2.4} />
                      </button>
                    ) : (
                      <button aria-label="Voice input" onClick={() => setListening(true)}
                        className="glass glass-btn flex h-9 w-9 items-center justify-center rounded-full">
                        <Mic size={15} strokeWidth={1.9} />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
            <p className="pb-1 pt-2 text-center text-[10.5px] text-[var(--ink-3)]">Sara can make mistakes. Double-check anything important.</p>
          </div>

          {/* slide-over menu */}
          <div className={`absolute inset-0 z-50 ${menuOpen ? "" : "pointer-events-none"}`} aria-hidden={!menuOpen}>
            <button aria-label="Close menu" onClick={() => setMenuOpen(false)}
              className={`absolute inset-0 bg-[#14172b]/25 backdrop-blur-[6px] transition-opacity duration-300 ${menuOpen ? "opacity-100" : "opacity-0"}`} />
            <aside
              className={`glass-strong absolute inset-y-0 left-0 flex w-[80%] max-w-[300px] flex-col rounded-r-[36px] px-4 pb-5 pt-5 transition-transform duration-500 ${menuOpen ? "translate-x-0" : "-translate-x-[110%]"}`}
              style={{ transitionTimingFunction: "cubic-bezier(.32,.72,.24,1)" }}
            >
              <div className="flex items-center gap-2.5 px-1">
                <div className="orb flex h-9 w-9 items-center justify-center rounded-full" style={{ animation: "none" }}>
                  <Sparkles size={15} className="text-white" />
                </div>
                <div className="flex-1">
                  <p className="text-[15px] font-semibold leading-tight">Sara</p>
                  <p className="text-[11.5px] text-[var(--ink-2)]">{model === "fast" ? "Sara Fast" : "Sara Thinking"}</p>
                </div>
                <button aria-label="Close menu" onClick={() => setMenuOpen(false)}
                  className="glass glass-btn flex h-8 w-8 items-center justify-center rounded-full">
                  <X size={14} />
                </button>
              </div>

              <button onClick={newChat}
                className="glass-btn mt-5 flex items-center justify-center gap-2 rounded-full py-2.5 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_rgba(106,124,255,0.4),inset_0_1px_0_rgba(255,255,255,0.6)]"
                style={{ background: "linear-gradient(140deg,#7aa2ff,#a678ff 60%,#ff8fc7)" }}>
                <SquarePen size={14} /> New chat
              </button>

              <label className="glass mt-3 flex items-center gap-2 rounded-full px-3.5 py-2.5">
                <Search size={14} className="shrink-0 text-[var(--ink-3)]" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats"
                  aria-label="Search chats" className="w-full min-w-0 bg-transparent text-[13.5px]" />
                {search && (
                  <button aria-label="Clear search" onClick={() => setSearch("")}><X size={13} className="text-[var(--ink-3)]" /></button>
                )}
              </label>

              <p className="px-1 pb-1.5 pt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-3)]">Chats</p>
              <div className="no-scrollbar -mx-1 flex-1 overflow-y-auto px-1">
                {history.length === 0 ? (
                  <p className="px-2 py-3 text-[13px] text-[var(--ink-2)]">No chats match.</p>
                ) : history.map((s) => (
                  <div key={s.id}
                    className={`group mb-1 flex items-center gap-2 rounded-[18px] px-3 py-2.5 transition ${s.id === activeId ? "glass" : "hover:bg-[var(--hover)]"}`}>
                    <MessageCircle size={14} className="shrink-0 text-[var(--ink-3)]" />
                    <button onClick={() => { setActiveId(s.id); setMenuOpen(false); }}
                      className="min-w-0 flex-1 truncate text-left text-[13.5px] font-medium [overflow-wrap:anywhere]">
                      {s.title}
                    </button>
                    <button aria-label={`Delete chat ${s.title}`} onClick={() => deleteSession(s.id)}
                      className="glass-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ink-3)] hover:bg-[var(--hover)]">
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="glass mt-3 space-y-1 rounded-[24px] p-1.5">
                <button onClick={() => setDark((v) => !v)} aria-pressed={dark}
                  className="flex w-full items-center gap-2.5 rounded-[18px] px-3 py-2.5 text-left transition hover:bg-[var(--hover)]">
                  {dark ? <Sun size={15} className="text-[#ffb86b]" /> : <Moon size={15} className="text-[#6a7cff]" />}
                  <span className="flex-1 text-[13.5px] font-medium">{dark ? "Light glass" : "Dark glass"}</span>
                  <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors duration-300 ${dark ? "bg-[#6a7cff]" : "bg-[var(--track)]"}`}>
                    <span className={`h-4 w-4 rounded-full bg-white shadow transition-transform duration-300 ${dark ? "translate-x-4" : ""}`} />
                  </span>
                </button>
                <button onClick={() => setSolid((v) => !v)} aria-pressed={solid}
                  className="flex w-full items-center gap-2.5 rounded-[18px] px-3 py-2.5 text-left transition hover:bg-[var(--hover)]">
                  <Droplets size={15} className="text-[#3ec6a7]" />
                  <span className="flex-1 text-[13.5px] font-medium">Reduce transparency</span>
                  <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors duration-300 ${solid ? "bg-[#6a7cff]" : "bg-[var(--track)]"}`}>
                    <span className={`h-4 w-4 rounded-full bg-white shadow transition-transform duration-300 ${solid ? "translate-x-4" : ""}`} />
                  </span>
                </button>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
