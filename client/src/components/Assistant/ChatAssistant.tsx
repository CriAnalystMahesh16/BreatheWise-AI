import React, { useState, useRef, useEffect } from 'react';
import { Bot, User, Send, Sparkles, AlertTriangle, ShieldCheck } from 'lucide-react';
import { ChatMessage, HealthProfile } from '../../types';
import { clientApi } from '../../api/clientApi';

interface ChatAssistantProps {
  currentAqi: number;
  locationName: string;
  dominantPollutant: string;
  profile: HealthProfile;
}

export const ChatAssistant: React.FC<ChatAssistantProps> = ({
  currentAqi,
  locationName,
  dominantPollutant,
  profile,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content: `Hello! I am your BreatheWise AI Respiratory Copilot. I analyze real-time air quality in ${locationName} (current AQI ${currentAqi}) and cross-reference your health profile. How can I assist your respiratory safety today?`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      source: 'GEMINI_AI_LIVE'
    }
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isSending]);

  const handleSendMessage = async (textToSend?: string) => {
    const messageContent = (textToSend || input).trim();
    if (!messageContent || isSending) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: messageContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMessage]);
    if (!textToSend) setInput('');
    setIsSending(true);

    try {
      const response = await clientApi.sendChatMessage(
        messageContent,
        messages,
        {
          aqi: currentAqi,
          locationName,
          dominantPollutant,
          profile
        }
      );

      const botMessage: ChatMessage = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        content: response.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        hasEmergencyWarning: response.hasEmergencyWarning,
        source: response.source
      };

      setMessages(prev => [...prev, botMessage]);
    } catch {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: 'Unable to reach the Gemini copilot service right now. Please try again or check connection.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsSending(false);
    }
  };

  const QUICK_QUESTIONS = [
    'Can I go jogging this afternoon?',
    'Should I keep windows open today?',
    'Is an N95 mask needed outside?',
    'Safety tips for asthma today',
  ];

  return (
    <section className="mt-8 bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-700/80 flex flex-col h-[650px]" aria-labelledby="chat-heading">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700/60">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="w-6 h-6 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <h3 id="chat-heading" className="text-xl font-bold text-slate-900 dark:text-white">
              BreatheWise Conversational Health Assistant
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Powered by Google Gemini 1.5 Flash • Context: {locationName} (AQI {currentAqi})
          </p>
        </div>

        <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-2.5 py-1 rounded-full">
          <ShieldCheck className="w-3.5 h-3.5" /> Medical Safety Filter Active
        </span>
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1 scrollbar-thin" role="log" aria-label="Respiratory health chat conversation" aria-live="polite">
        {messages.map((m) => {
          const isUser = m.role === 'user';
          return (
            <div
              key={m.id}
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
            >
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white font-bold text-xs ${
                  isUser
                    ? 'bg-teal-600'
                    : 'bg-gradient-to-tr from-purple-600 to-indigo-600 shadow-sm shadow-purple-500/20'
                }`}
                aria-hidden="true"
              >
                {isUser ? <User className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
              </div>

              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-4 text-xs sm:text-sm leading-relaxed ${
                  isUser
                    ? 'bg-teal-600 text-white rounded-tr-none'
                    : m.hasEmergencyWarning
                    ? 'bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-100 rounded-tl-none'
                    : 'bg-slate-100 dark:bg-slate-750 text-slate-900 dark:text-slate-100 rounded-tl-none'
                }`}
              >
                {m.hasEmergencyWarning && (
                  <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300 mb-1">
                    <AlertTriangle className="w-4 h-4" />
                    EMERGENCY DISTRESS NOTICE
                  </div>
                )}
                <div className="whitespace-pre-wrap">{m.content}</div>
                <div
                  className={`mt-1.5 text-[10px] ${
                    isUser ? 'text-teal-200 text-right' : 'text-slate-400'
                  }`}
                >
                  {m.timestamp}
                </div>
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-purple-600 flex items-center justify-center text-white shrink-0">
              <Sparkles className="w-4 h-4 animate-spin" />
            </div>
            <div className="bg-slate-100 dark:bg-slate-750 p-3.5 rounded-2xl rounded-tl-none text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-500 animate-bounce" />
              <span className="w-2 h-2 rounded-full bg-purple-500 animate-bounce [animation-delay:0.2s]" />
              <span className="w-2 h-2 rounded-full bg-purple-500 animate-bounce [animation-delay:0.4s]" />
              <span>Gemini is generating response...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompt Chips */}
      <div className="pt-2 pb-3 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
        <span className="text-[11px] font-semibold text-slate-500 shrink-0">Suggestions:</span>
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => handleSendMessage(q)}
            disabled={isSending}
            className="shrink-0 px-2.5 py-1 text-xs rounded-full border border-slate-200 dark:border-slate-700 hover:border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-slate-700 dark:text-slate-300 transition"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="pt-2 border-t border-slate-200 dark:border-slate-700/60 flex items-center gap-2"
        role="form"
        aria-label="Ask BreatheWise Assistant"
      >
        <label htmlFor="assistant-input" className="sr-only">
          Ask a question about respiratory health and air quality
        </label>
        <input
          id="assistant-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question (e.g. Can I run outdoors today?)..."
          disabled={isSending}
          className="flex-1 py-2.5 px-4 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-950 transition"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          className="p-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-50 transition"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </section>
  );
};
