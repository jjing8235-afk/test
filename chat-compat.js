// TT sets this on #chat only while the bounded renderer owns its spacers.
export const ttBoundedChat = chat => chat.dataset?.ttChatSurface === 'bounded';
// Observe active DOM ownership, not plugin installation or private settings.
export const externalMessageRendering = chat => ttBoundedChat(chat) || chat.classList.contains('bai-bai-toolkit-long-chat-render-optimized');
export const externalScrollControl = chat => externalMessageRendering(chat)
    || chat.classList.contains('bai-bai-toolkit-long-chat-bottom-anchored');
