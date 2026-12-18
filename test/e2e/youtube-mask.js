() => {
  // Names are masked before a capture goes anywhere: authors, then every @handle written in a
  // message, a translation of ours or an address. Photos are viewers' faces: hidden too.
  const chat = document.querySelector('yt-live-chat-app');
  for (const n of chat.querySelectorAll('#author-name')) {
    for (const t of n.childNodes) if (t.nodeType === 3 && t.nodeValue.trim()) t.nodeValue = '@***';
  }
  const walk = document.createTreeWalker(chat, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode;
    if (t.nodeValue.includes('@')) t.nodeValue = t.nodeValue.replace(/@[^\s@,:;!?]+/g, '@***');
  }
  for (const e of chat.querySelectorAll('yt-img-shadow')) e.style.visibility = 'hidden';
  // The ticker names the Super Chat authors without an @.
  for (const e of chat.querySelectorAll('yt-live-chat-ticker-renderer')) e.style.display = 'none';
}
