import React, { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Globe,
  Hash,
  MessageSquare,
  Plus,
  Send,
  Share2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ChatChannel, ChatMessageItem, FriendSummary, UserAccount } from '../types/proxy';

interface SocialOverlayProps {
  open: boolean;
  user: UserAccount | null;
  token: string | null;
  friends: FriendSummary[];
  friendRequests: FriendSummary[];
  onClose: () => void;
  onRefreshFriends: () => void;
  onUserUpdate: (u: UserAccount) => void;
  onOpenAuth: () => void;
}

export const SocialOverlay: React.FC<SocialOverlayProps> = ({
  open,
  user,
  token,
  friends,
  friendRequests,
  onClose,
  onRefreshFriends,
  onUserUpdate,
  onOpenAuth,
}) => {
  const [tab, setTab] = useState<'friends' | 'chat'>('friends');
  const [friendUsernameInput, setFriendUsernameInput] = useState('');
  const [feedback, setFeedback] = useState('');
  const [giftTarget, setGiftTarget] = useState<FriendSummary | null>(null);
  const [giftAmount, setGiftAmount] = useState('25');

  // Chat State
  const [channels, setChannels] = useState<ChatChannel[]>([]);
  const [activeChannelId, setActiveChannelId] = useState('global');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [chatText, setChatText] = useState('');
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);

  const loadChannels = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/chat/channels', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (Array.isArray(data.channels)) setChannels(data.channels);
    } catch {}
  };

  const loadMessages = async (chId: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/chat/messages?channelId=${encodeURIComponent(chId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data.messages)) setMessages(data.messages);
    } catch {}
  };

  useEffect(() => {
    if (!open || !token) return;
    onRefreshFriends();
    loadChannels();
    loadMessages(activeChannelId);
    const id = window.setInterval(() => {
      if (tab === 'chat') loadMessages(activeChannelId);
    }, 4000);
    return () => window.clearInterval(id);
  }, [open, token, tab, activeChannelId]);

  if (!open) return null;

  const sendFriendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !friendUsernameInput.trim()) return;
    setFeedback('');
    const res = await fetch('/api/friends/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ targetUsername: friendUsernameInput.trim() }),
    });
    const data = await res.json();
    setFeedback(data.message || data.error || '');
    if (res.ok && data.user) {
      onUserUpdate(data.user);
      setFriendUsernameInput('');
      onRefreshFriends();
    }
  };

  const respondRequest = async (fromUsername: string, accept: boolean) => {
    if (!token) return;
    const res = await fetch(accept ? '/api/friends/accept' : '/api/friends/decline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fromUsername }),
    });
    const data = await res.json();
    if (res.ok && data.user) {
      onUserUpdate(data.user);
      onRefreshFriends();
      loadChannels();
    }
  };

  const removeFriend = async (targetUsername: string) => {
    if (!token) return;
    const res = await fetch('/api/friends/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ targetUsername }),
    });
    const data = await res.json();
    if (res.ok && data.user) {
      onUserUpdate(data.user);
      onRefreshFriends();
    }
  };

  const sendGiftToFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !giftTarget) return;
    const res = await fetch('/api/coins/gift', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ toUsername: giftTarget.username, amount: Number(giftAmount) || 0 }),
    });
    const data = await res.json();
    setFeedback(data.message || data.error || '');
    if (res.ok && data.user) {
      onUserUpdate(data.user);
      setGiftTarget(null);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !chatText.trim()) return;
    const text = chatText.trim();
    setChatText('');
    const res = await fetch('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ channelId: activeChannelId, text }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.messages)) setMessages(data.messages);
  };

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !groupName.trim() || groupMembers.length === 0) return;
    const res = await fetch('/api/chat/groups/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: groupName.trim(), members: groupMembers }),
    });
    const data = await res.json();
    if (res.ok && data.channel) {
      setGroupModalOpen(false);
      setGroupName('');
      setGroupMembers([]);
      await loadChannels();
      setActiveChannelId(data.channel.id);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white dark:bg-[#0e0e18] border-l border-slate-200 dark:border-white/10 flex flex-col shadow-2xl"
      >
        <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-500" />
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">Friends & Social Chat</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!user ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <Users className="w-10 h-10 text-indigo-500 opacity-75" />
            <div className="text-sm font-bold text-slate-900 dark:text-white">Sign in to connect with friends</div>
            <p className="text-xs text-slate-500">Add friends, donate coins in one click, share movies/music/videos, and chat in Global, DM, or Group rooms.</p>
            <button onClick={onOpenAuth} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold">
              Sign In / Create Account
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1 p-2 border-b border-slate-200 dark:border-white/10">
              <button
                onClick={() => setTab('friends')}
                className={`py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  tab === 'friends' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Friends ({friends.length})
              </button>
              <button
                onClick={() => setTab('chat')}
                className={`py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  tab === 'chat' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" /> Chat Rooms
              </button>
            </div>

            {tab === 'friends' ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <form onSubmit={sendFriendRequest} className="flex gap-2">
                  <input
                    value={friendUsernameInput}
                    onChange={(e) => setFriendUsernameInput(e.target.value)}
                    placeholder="Add friend by @username..."
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs outline-none focus:border-indigo-500"
                  />
                  <button type="submit" className="px-3.5 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1">
                    <UserPlus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>

                {feedback && (
                  <div className="text-xs px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-500 font-medium">
                    {feedback}
                  </div>
                )}

                {friendRequests.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-500">
                      Incoming Requests ({friendRequests.length})
                    </div>
                    {friendRequests.map((req) => (
                      <div
                        key={req.username}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25"
                      >
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">@{req.displayName}</span>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => respondRequest(req.username, true)}
                            className="p-1.5 rounded-lg bg-emerald-500 text-black"
                            title="Accept"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => respondRequest(req.username, false)}
                            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-500"
                            title="Decline"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Your Friends</div>
                  {friends.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No friends added yet. Enter a username above to add one!</p>
                  ) : (
                    friends.map((f) => (
                      <div
                        key={f.username}
                        className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">@{f.displayName}</div>
                          <div className="text-[10px] text-slate-500">
                            {f.coins.toLocaleString()} coins · {f.elo} ELO
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => {
                              setGiftTarget(f);
                              setGiftAmount('25');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 text-[11px] font-bold inline-flex items-center gap-1"
                            title="Donate Coins"
                          >
                            <Coins className="w-3 h-3" /> Donate
                          </button>
                          <button
                            onClick={() => {
                              const pair = [user.username, f.username].sort();
                              setActiveChannelId(`dm:${pair[0]}:${pair[1]}`);
                              setTab('chat');
                            }}
                            className="p-1.5 rounded-lg bg-indigo-500/15 text-indigo-500"
                            title="Direct Message"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => removeFriend(f.username)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                            title="Remove friend"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {giftTarget && (
                  <form
                    onSubmit={sendGiftToFriend}
                    className="rounded-2xl p-3.5 bg-amber-500/10 border border-amber-500/30 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-amber-500">
                      <span>Donate Coins to @{giftTarget.displayName}</span>
                      <button type="button" onClick={() => setGiftTarget(null)}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        max={user.coins}
                        value={giftAmount}
                        onChange={(e) => setGiftAmount(e.target.value)}
                        className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-black/40 border border-amber-500/30 text-xs font-mono outline-none"
                      />
                      <button type="submit" className="px-4 rounded-lg bg-amber-500 text-black text-xs font-bold">
                        Send Coins
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              /* Chat Interface */
              <div className="flex-1 flex flex-col min-h-0">
                <div className="p-2.5 border-b border-slate-200 dark:border-white/10 flex items-center gap-1.5 overflow-x-auto">
                  {channels.map((ch) => (
                    <button
                      key={ch.id}
                      onClick={() => setActiveChannelId(ch.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 inline-flex items-center gap-1 ${
                        activeChannelId === ch.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {ch.kind === 'global' ? <Globe className="w-3 h-3" /> : <Hash className="w-3 h-3" />}
                      {ch.name}
                    </button>
                  ))}
                  <button
                    onClick={() => setGroupModalOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-bold shrink-0 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Group
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-8">No messages in this channel yet — say hello!</p>
                  ) : (
                    messages.map((m) => {
                      const mine = m.from === user.username;
                      return (
                        <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                          <div className="text-[10px] text-slate-400 mb-0.5 px-1">@{m.displayName}</div>
                          <div
                            className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs ${
                              mine
                                ? 'bg-indigo-600 text-white rounded-br-sm'
                                : 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={sendMessage} className="p-3 border-t border-slate-200 dark:border-white/10 flex gap-2">
                  <input
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs outline-none"
                  />
                  <button type="submit" className="px-3.5 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                    <Send className="w-4 h-4" />
                  </button>
                </form>

                {groupModalOpen && (
                  <form
                    onSubmit={createGroup}
                    className="p-3 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>Create Group Chat</span>
                      <button type="button" onClick={() => setGroupModalOpen(false)}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder="Group name..."
                      className="w-full h-9 px-3 rounded-lg bg-white dark:bg-black/40 border border-slate-200 dark:border-white/10 text-xs outline-none"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {friends.map((f) => {
                        const checked = groupMembers.includes(f.username);
                        return (
                          <button
                            type="button"
                            key={f.username}
                            onClick={() =>
                              setGroupMembers((prev) =>
                                checked ? prev.filter((x) => x !== f.username) : [...prev, f.username]
                              )
                            }
                            className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                              checked
                                ? 'bg-indigo-600 text-white border-indigo-500'
                                : 'bg-white dark:bg-white/5 border-slate-200 dark:border-white/10'
                            }`}
                          >
                            @{f.displayName}
                          </button>
                        );
                      })}
                    </div>
                    <button type="submit" className="w-full py-2 rounded-lg bg-emerald-500 text-black text-xs font-bold">
                      Create Group
                    </button>
                  </form>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

// Reusable Friend Share Picker Modal
export const ShareToFriendModal: React.FC<{
  item: { kind: 'movie' | 'youtube' | 'music' | 'chess_review' | 'chess_challenge'; title: string; subtitle?: string; payload: Record<string, unknown> } | null;
  friends: FriendSummary[];
  token: string | null;
  onClose: () => void;
  onOpenAuth: () => void;
}> = ({ item, friends, token, onClose, onOpenAuth }) => {
  const [status, setStatus] = useState('');

  if (!item) return null;

  const sendTo = async (username: string) => {
    if (!token) {
      onOpenAuth();
      return;
    }
    const res = await fetch('/api/share/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ toUsername: username, ...item }),
    });
    const data = await res.json();
    setStatus(data.message || data.error || 'Shared!');
    if (res.ok) {
      window.setTimeout(() => {
        setStatus('');
        onClose();
      }, 900);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl p-5 bg-white dark:bg-[#12121f] border border-slate-200 dark:border-white/15 space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Share2 className="w-4 h-4 text-indigo-500" /> Share with Friend
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-900 dark:hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="text-xs text-slate-500 truncate">{item.title}</div>
        {friends.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">Add a friend in the Friends drawer first to send live pop-up shares!</p>
        ) : (
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {friends.map((f) => (
              <button
                key={f.username}
                onClick={() => sendTo(f.username)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-indigo-500/20 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                <span>@{f.displayName}</span>
                <span className="text-indigo-500 text-[11px]">Send</span>
              </button>
            ))}
          </div>
        )}
        {status && <div className="text-xs text-emerald-500 font-semibold">{status}</div>}
      </div>
    </div>
  );
};
