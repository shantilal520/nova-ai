
const $ = (id) => document.getElementById(id);

const chatArea = $("chatArea");
const messagesEl = $("messages");
const welcome = $("welcome");
const input = $("messageInput");
const sendBtn = $("sendBtn");
const imageInput = $("imageInput");
const imagePreview = $("imagePreview");

let chats = JSON.parse(localStorage.getItem("nova_chats") || "[]");
let activeChatId = null;
let selectedImage = null;
let busy = false;

function saveChats() {
  localStorage.setItem("nova_chats", JSON.stringify(chats));
}

function currentChat() {
  return chats.find(c => c.id === activeChatId);
}

function createChat() {
  const chat = {
    id: crypto.randomUUID(),
    title: "New Conversation",
    messages: [],
    interactionId: null
  };

  chats.unshift(chat);
  activeChatId = chat.id;

  saveChats();
  renderHistory();
  renderMessages();
  closeSidebar();
}

function renderHistory() {
  const list = $("historyList");
  list.replaceChildren();

  chats.forEach(chat => {
    const item = document.createElement("div");
    item.className = "history-item" +
      (chat.id === activeChatId ? " active" : "");

    const open = document.createElement("button");
    open.className = "history-item";
    open.style.flex = "1";
    open.innerHTML = "◷";
    const title = document.createElement("span");
    title.className = "history-title";
    title.textContent = chat.title;
    open.append(title);

    open.onclick = () => {
      activeChatId = chat.id;
      renderHistory();
      renderMessages();
      closeSidebar();
    };

    const del = document.createElement("button");
    del.className = "delete-chat";
    del.textContent = "×";
    del.title = "Delete conversation";

    del.onclick = (e) => {
      e.stopPropagation();
      chats = chats.filter(c => c.id !== chat.id);

      if (activeChatId === chat.id) {
        activeChatId = null;
        renderMessages();
      }

      saveChats();
      renderHistory();
    };

    item.append(open, del);
    list.append(item);
  });
}

function addMessage(role, text, image = null) {
  const message = document.createElement("div");
  message.className = `message ${role}`;

  if (role === "assistant") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "✦";
    message.append(avatar);
  }

  const content = document.createElement("div");
  content.className = "message-content";

  if (image) {
    const img = document.createElement("img");
    img.src = image;
    img.className = "message-image";
    img.alt = "Uploaded image";
    content.append(img);
  }

  const textNode = document.createElement("div");
  textNode.textContent = text;
  content.append(textNode);

  message.append(content);

  if (role === "user") {
    message.append(content);
  }

  messagesEl.append(message);
  chatArea.scrollTop = chatArea.scrollHeight;

  return message;
}

function renderMessages() {
  messagesEl.replaceChildren();

  const chat = currentChat();

  welcome.style.display =
    chat && chat.messages.length ? "none" : "block";

  if (!chat) return;

  chat.messages.forEach(m => {
    addMessage(m.role, m.text);
  });

  chatArea.scrollTop = chatArea.scrollHeight;
}

function updateTitle(chat) {
  if (chat.messages.length === 1) {
    chat.title = chat.messages[0].text
      .slice(0, 32) || "Image Conversation";

    renderHistory();
  }
}

async function sendMessage(text = null) {
  if (busy) return;

  const message = (text ?? input.value).trim();

  if (!message && !selectedImage) return;

  if (!currentChat()) createChat();

  const chat = currentChat();
  const image = selectedImage;

  busy = true;
  sendBtn.disabled = true;

  welcome.style.display = "none";

  const userText = message || "Please analyze this image.";

  addMessage("user", userText, image?.url);

  chat.messages.push({
    role: "user",
    text: userText
  });

  updateTitle(chat);
  saveChats();

  input.value = "";
  input.style.height = "auto";

  selectedImage = null;
  imagePreview.replaceChildren();

  const loading = addMessage(
    "assistant",
    "NOVA is thinking..."
  );

  loading.querySelector(".message-content").classList.add("typing");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message,
        image: image?.data || null,
        mimeType: image?.mimeType || null,
        previousInteractionId: chat.interactionId
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Something went wrong.");
    }

    chat.interactionId = data.interactionId;

    loading.remove();

    addMessage("assistant", data.reply);

    chat.messages.push({
      role: "assistant",
      text: data.reply
    });

    saveChats();

  } catch (error) {
    loading.remove();

    addMessage(
      "assistant",
      "⚠️ Error: " + error.message
    );

    // Allow retrying the same user message.
    chat.messages.pop();
    saveChats();

  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.focus();
  }
}

// SEND BUTTON

sendBtn.addEventListener("click", () => sendMessage());

input.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 150) + "px";
});

// NEW CHAT

$("newChat").addEventListener("click", createChat);

// SUGGESTIONS

document.querySelectorAll(".suggestion").forEach(btn => {
  btn.addEventListener("click", () => {
    sendMessage(btn.dataset.prompt);
  });
});

// IMAGE UPLOAD

$("uploadBtn").addEventListener("click", () => {
  imageInput.click();
});

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];

  if (!file) return;

  const allowed = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowed.includes(file.type)) {
    alert("Please select a JPG, PNG or WebP image.");
    imageInput.value = "";
    return;
  }

  if (file.size > 7 * 1024 * 1024) {
    alert("Image must be smaller than 7 MB.");
    imageInput.value = "";
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    selectedImage = {
      data: reader.result.split(",")[1],
      url: reader.result,
      mimeType: file.type
    };

    imagePreview.replaceChildren();

    const img = document.createElement("img");
    img.src = reader.result;

    const remove = document.createElement("button");
    remove.id = "removeImage";
    remove.textContent = "×";

    remove.onclick = () => {
      selectedImage = null;
      imagePreview.replaceChildren();
      imageInput.value = "";
    };

    imagePreview.append(img, remove);
  };

  reader.readAsDataURL(file);
  imageInput.value = "";
});

// VOICE INPUT

$("voiceBtn").addEventListener("click", () => {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert("Voice input is not supported in this browser. Try Chrome.");
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.interimResults = true;
  recognition.continuous = false;

  const voiceBtn = $("voiceBtn");
  voiceBtn.textContent = "🔴";

  recognition.onresult = event => {
    let transcript = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }

    input.value = transcript;
    input.dispatchEvent(new Event("input"));
  };

  recognition.onerror = () => {
    voiceBtn.textContent = "🎙";
  };

  recognition.onend = () => {
    voiceBtn.textContent = "🎙";
  };

  recognition.start();
});

// THEME

function toggleTheme() {
  document.body.classList.toggle("light");

  const light = document.body.classList.contains("light");

  localStorage.setItem("nova_theme", light ? "light" : "dark");
}

$("themeToggle").addEventListener("click", toggleTheme);
$("topTheme").addEventListener("click", toggleTheme);

if (localStorage.getItem("nova_theme") === "light") {
  document.body.classList.add("light");
}

// MOBILE SIDEBAR

function closeSidebar() {
  $("sidebar").classList.remove("open");
  $("mobileOverlay").classList.remove("show");
}

$("menuBtn").addEventListener("click", () => {
  $("sidebar").classList.add("open");
  $("mobileOverlay").classList.add("show");
});

$("closeSidebar").addEventListener("click", closeSidebar);
$("mobileOverlay").addEventListener("click", closeSidebar);

// INITIALIZE

renderHistory();

if (chats.length) {
  activeChatId = chats[0].id;
  renderHistory();
  renderMessages();
}
