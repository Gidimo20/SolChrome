'use client';
import { FormEvent, useEffect, useState, useSyncExternalStore } from 'react';
import { subscribeLiveSol, getLiveSolSnapshot, getLiveSolServerSnapshot, formatUsd } from '@/lib/live-market-store';
type ChatMessage = { id: string; author_name: string; author_role: string; content: string; tags?: string[]; created_at: string; reactions: { like: number; dislike: number } };
function userKey() { const key='solchrome-chat-user'; let value=sessionStorage.getItem(key); if(!value){value=crypto.randomUUID();sessionStorage.setItem(key,value);} return value; }
export default function CommunityChat() {
  const liveMarket = useSyncExternalStore(subscribeLiveSol, getLiveSolSnapshot, getLiveSolServerSnapshot);
  const [messages,setMessages]=useState<ChatMessage[]>([]),[authorName,setAuthorName]=useState(''),[content,setContent]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  async function loadMessages(){try{const response=await fetch('/api/chat',{cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error||'Chat unavailable');setMessages((data.messages||[]).filter((m:ChatMessage)=>m.author_role==='member'));setError('');}catch(e){setError(e instanceof Error?e.message:'Chat unavailable');}}
  useEffect(()=>{loadMessages();const timer=setInterval(loadMessages,5000);return()=>clearInterval(timer);},[]);
  async function submitMessage(event:FormEvent){event.preventDefault();setLoading(true);setError('');try{const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({authorName:authorName.trim()||'Guest',content})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not send message');setContent('');await loadMessages();}catch(e){setError(e instanceof Error?e.message:'Could not send message');}finally{setLoading(false);}}
  async function react(messageId:string,reaction:'like'|'dislike'){try{await fetch('/api/chat/reaction',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messageId,reaction,userKey:userKey()})});await loadMessages();}catch{setError('Could not save reaction.');}}
  return <section className="panel community-chat" id="chat">
    <div className="chat-sol-price" aria-live="polite"><span className="live-indicator"><i/> SOL LIVE</span><strong>{liveMarket?.price ? formatUsd(liveMarket.price, liveMarket.price < 1 ? 5 : 2) : 'Connecting…'}</strong><small>{liveMarket?.change24h != null ? (liveMarket.change24h >= 0 ? '+' : '') + liveMarket.change24h.toFixed(2) + '% · 24H' : 'CoinGecko market feed'}</small></div>
    <div className="panel-head"><div><div className="eyebrow">COMMUNITY DISCUSSION</div><h2>SolChrome market chat</h2><p>Share research, trading ideas and market theses with other SolChrome members.</p></div><span className="chart-source">LIVE CHAT</span></div>
    {error&&<p className="error-text">{error}</p>}
    <div className="chat-messages" aria-live="polite">{messages.map(message=><article className="chat-message" key={message.id}>
      <div className="chat-message-head"><strong>{message.author_name}</strong><time>{new Date(message.created_at).toLocaleString()}</time></div>
      {(message.tags?.length||0)>0&&<div className="chat-tags">{(message.tags||[]).map(tag=><span key={tag}>#{tag}</span>)}</div>}
      <div className="whitespace-pre-line">{message.content.replaceAll('\\n','\n')}</div>
      <div className="chat-actions"><button onClick={()=>react(message.id,'like')} aria-label="Like message">▲ {message.reactions?.like||0}</button><button onClick={()=>react(message.id,'dislike')} aria-label="Dislike message">▼ {message.reactions?.dislike||0}</button></div>
    </article>)}{!messages.length&&!error&&<p className="empty-copy">No community messages yet. Start the discussion.</p>}</div>
    <form className="chat-compose" onSubmit={submitMessage}><input aria-label="Display name" value={authorName} onChange={e=>setAuthorName(e.target.value)} placeholder="Display name" maxLength={40}/><textarea aria-label="Chat message" value={content} onChange={e=>setContent(e.target.value)} placeholder="Share your market thesis, token research or trading idea…" maxLength={500} required/><button disabled={loading}>{loading?'Posting…':'Post message'}</button></form>
  </section>;
}
