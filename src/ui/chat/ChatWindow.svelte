<script lang="ts">
  import type { DocumentStore } from '../../storage/document-store';
  import type { ClientSync } from '../../client/client-sync';
  import type { UserDoc, ChatMessageDoc } from '../../core/types';

  export let documentStore: DocumentStore;
  export let clientSync: ClientSync | null = null;
  export let user: UserDoc | null = null;

  let messageText = '';
  let messages: ChatMessageDoc[] = [];
  let autoScroll = true;

  // Load initial messages
  $: {
    if (documentStore) {
      const allMessages = Object.values(documentStore.collections.messages || {});
      messages = allMessages.sort((a, b) => a.timestamp - b.timestamp).slice(-100);
    }
  }

  function sendMessage() {
    if (!messageText.trim() || !clientSync || !user) return;

    const content = messageText.trim();
    
    // Parse for inline rolls [[formula]]
    const processedContent = processInlineRolls(content);

    const messageData: Partial<ChatMessageDoc> = {
      type: 'chat',
      content: processedContent,
      user: user._id,
      timestamp: Date.now(),
      rolls: extractRolls(content),
    };

    // Send via intent
    clientSync.sendIntent({
      txId: crypto.randomUUID(),
      ops: [{
        kind: 'create',
        coll: 'messages',
        data: messageData as ChatMessageDoc
      }]
    });

    messageText = '';
  }

  function processInlineRolls(content: string): string {
    // Replace [[formula]] with styled spans
    return content.replace(/\[\[([^\]]+)\]\]/g, (match, formula) => {
      return `<span class="inline-roll" title="Roll: ${formula}">🎲 ${formula}</span>`;
    });
  }

  function extractRolls(content: string): Array<{ formula: string; result?: string }> {
    const rolls: Array<{ formula: string; result?: string }> = [];
    const matches = content.matchAll(/\[\[([^\]]+)\]\]/g);
    for (const match of matches) {
      rolls.push({ formula: match[1] });
    }
    return rolls;
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  }

  // Command handling
  function parseCommand(text: string): { command: string; args: string[] } | null {
    if (!text.startsWith('/')) return null;
    
    const parts = text.slice(1).trim().split(/\s+/);
    const command = parts[0].toLowerCase();
    const args = parts.slice(1);
    
    return { command, args };
  }

  async function handleCommand(text: string) {
    const parsed = parseCommand(text);
    if (!parsed || !clientSync) return;

    const { command, args } = parsed;

    switch (command) {
      case 'roll':
      case 'r':
        // Send roll intent
        if (args.length > 0) {
          const formula = args.join(' ');
          clientSync.sendIntent({
            txId: crypto.randomUUID(),
            ops: [],
            extra: { type: 'roll', formula }
          } as any);
        }
        break;
      
      case 'gmroll':
      case 'gr':
        // GM-only roll
        if (user?.system.role === 'GM') {
          const formula = args.join(' ');
          clientSync.sendIntent({
            txId: crypto.randomUUID(),
            ops: [],
            extra: { type: 'roll', formula, whisper: 'gm' }
          } as any);
        }
        break;
      
      case 'emote':
        // Emote message
        const emoteText = args.join(' ');
        clientSync.sendIntent({
          txId: crypto.randomUUID(),
          ops: [{
            kind: 'create',
            coll: 'messages',
            data: {
              type: 'emote',
              content: emoteText,
              user: user?._id,
              timestamp: Date.now()
            } as ChatMessageDoc
          }]
        });
        break;
      
      case 'w':
      case 'whisper':
        // Whisper to specific user
        const target = args[0];
        const whisperText = args.slice(1).join(' ');
        if (target && whisperText) {
          clientSync.sendIntent({
            txId: crypto.randomUUID(),
            ops: [{
              kind: 'create',
              coll: 'messages',
              data: {
                type: 'whisper',
                content: whisperText,
                user: user?._id,
                whisper: [target],
                timestamp: Date.now()
              } as ChatMessageDoc
            }]
          });
        }
        break;
    }
  }

  async function onSubmit(e: Event) {
    e.preventDefault();
    
    if (messageText.startsWith('/')) {
      await handleCommand(messageText);
    } else {
      sendMessage();
    }
  }
</script>

<div class="chat-window">
  <div class="messages-container">
    {#if messages.length === 0}
      <div class="no-messages">
        <p>No messages yet. Start chatting!</p>
      </div>
    {:else}
      {#each messages as msg (msg._id)}
        <div class="message" class:emote={msg.type === 'emote'} class:whisper={msg.type === 'whisper'}>
          <div class="message-header">
            <span class="message-author">{msg.user || 'Unknown'}</span>
            <span class="message-time">{new Date(msg.timestamp).toLocaleTimeString()}</span>
          </div>
          <div class="message-content">
            {#if msg.type === 'emote'}
              <em>* {msg.content} *</em>
            {:else if msg.type === 'whisper'}
              <span class="whisper-label">🤫 Whisper: </span>
              {@html msg.content}
            {:else}
              {@html msg.content}
            {/if}
            
            {#if msg.rolls && msg.rolls.length > 0}
              <div class="message-rolls">
                {#each msg.rolls as roll}
                  <span class="roll-badge">🎲 {roll.formula}</span>
                {/each}
              </div>
            {/if}
          </div>
        </div>
      {/each}
    {/if}
  </div>

  <form class="chat-input-form" on:submit={onSubmit}>
    <textarea
      bind:value={messageText}
      on:keydown={handleKeyDown}
      placeholder="Type a message... Use [[1d20+5]] for inline rolls. /roll, /gmroll, /emote, /w"
      rows="2"
    ></textarea>
    <button type="submit" class="send-btn" disabled={!messageText.trim()}>
      Send
    </button>
  </form>
</div>

<style>
  .chat-window {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: #1e1e1e;
  }

  .messages-container {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .no-messages {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #666;
    font-style: italic;
  }

  .message {
    background: #2a2a2a;
    border-radius: 4px;
    padding: 8px;
    border-left: 3px solid transparent;
  }

  .message.emote {
    background: #2a3a2a;
    border-left-color: #4a4;
  }

  .message.whisper {
    background: #3a2a3a;
    border-left-color: #a4a;
  }

  .message-header {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: #888;
    margin-bottom: 4px;
  }

  .message-author {
    font-weight: 600;
    color: #4a9eff;
  }

  .message-time {
    font-size: 10px;
  }

  .message-content {
    font-size: 13px;
    line-height: 1.4;
    word-wrap: break-word;
  }

  .whisper-label {
    color: #a4a;
    font-weight: 600;
  }

  .inline-roll {
    background: #3a3a5a;
    padding: 2px 6px;
    border-radius: 3px;
    cursor: pointer;
    font-family: monospace;
    font-size: 12px;
  }

  .inline-roll:hover {
    background: #4a4a6a;
  }

  .message-rolls {
    margin-top: 6px;
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .roll-badge {
    background: #4a4a6a;
    padding: 2px 6px;
    border-radius: 3px;
    font-size: 11px;
    font-family: monospace;
  }

  .chat-input-form {
    display: flex;
    gap: 8px;
    padding: 8px;
    border-top: 1px solid #3a3a3a;
    background: #252525;
  }

  textarea {
    flex: 1;
    background: #1e1e1e;
    border: 1px solid #3a3a3a;
    color: #e0e0e0;
    padding: 8px;
    border-radius: 4px;
    resize: none;
    font-family: inherit;
    font-size: 13px;
  }

  textarea:focus {
    outline: none;
    border-color: #4a9eff;
  }

  .send-btn {
    padding: 8px 16px;
    background: #4a9eff;
    border: none;
    color: #000;
    font-weight: 600;
    border-radius: 4px;
    cursor: pointer;
    transition: background 0.15s;
  }

  .send-btn:hover:not(:disabled) {
    background: #5aafff;
  }

  .send-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
