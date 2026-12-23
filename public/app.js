const state = {
  page: "chat",
  models: [],
  messages: [],
  documents: [],
  examples: [],
  abortController: null
};

const elements = {
  sidebarStatus: document.getElementById("sidebar-status"),
  runtimeDot: document.getElementById("runtime-dot"),
  runtimeLabel: document.getElementById("runtime-label"),
  pageTitle: document.getElementById("page-title"),
  modelSelect: document.getElementById("model-select"),
  promptInput: document.getElementById("prompt-input"),
  messages: document.getElementById("messages"),
  welcome: document.getElementById("welcome"),
  chatScroll: document.getElementById("chat-scroll"),
  sendButton: document.getElementById("send-button"),
  stopButton: document.getElementById("stop-button"),
  documentList: document.getElementById("document-list"),
  documentCount: document.getElementById("document-count"),
  exampleList: document.getElementById("example-list"),
  exampleCount: document.getElementById("example-count"),
  downloadDataset: document.getElementById("download-dataset"),
  clearDataset: document.getElementById("clear-dataset"),
  toastRegion: document.getElementById("toast-region")
};

const systemMessage = {
  role: "system",
  content: "You are a professional assistant for frontend engineering and defensive cybersecurity. Use a polished, respectful, concise tone. Do not use emojis or emoticons. Give practical, clear answers. For cybersecurity, focus on secure coding, risk reduction, detection, incident response, threat modeling, and authorized learning environments. Do not assist with unauthorized access or harm. Ask clarifying questions when requirements are unclear."
};

const preferredModels = ["r10n-frontend", "r10n-cybersecurity", "r10n-fullstack"];

function showToast(message, kind = "info") {
  const toast = document.createElement("div");
  toast.className = `toast ${kind}`;
  toast.textContent = message;
  elements.toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await response.json() : null;
  if (!response.ok) throw new Error(body?.error || `Request failed with status ${response.status}.`);
  return body;
}

async function refreshStatus() {
  elements.runtimeLabel.textContent = "Connecting";
  elements.sidebarStatus.textContent = "Checking local runtime";
  elements.runtimeDot.classList.remove("connected");
  try {
    const result = await api("/api/status");
    if (!result.ok) throw new Error(result.error || "Ollama is unavailable.");
    state.models = (result.models || []).slice().sort((a, b) => {
      const aPriority = preferredModels.indexOf(a.name);
      const bPriority = preferredModels.indexOf(b.name);
      return (aPriority < 0 ? preferredModels.length : aPriority) -
        (bPriority < 0 ? preferredModels.length : bPriority);
    });
    const currentModel = elements.modelSelect.value;
    elements.modelSelect.replaceChildren();
    if (state.models.length === 0) {
      const option = document.createElement("option");
      option.value = "r10n-frontend";
      option.textContent = "r10n-frontend · not found";
      elements.modelSelect.append(option);
    } else {
      for (const model of state.models) {
        const option = document.createElement("option");
        option.value = model.name;
        option.textContent = model.name;
        elements.modelSelect.append(option);
      }
      elements.modelSelect.value = state.models.some((model) => model.name === currentModel)
        ? currentModel
        : state.models.find((model) => model.name === "r10n-frontend")?.name || state.models[0].name;
    }
    elements.runtimeLabel.textContent = "Ollama connected";
    elements.sidebarStatus.textContent = `${state.models.length} local model${state.models.length === 1 ? "" : "s"} ready`;
    elements.runtimeDot.classList.add("connected");
  } catch (error) {
    elements.runtimeLabel.textContent = "Ollama offline";
    elements.sidebarStatus.textContent = "Ollama not connected";
    showToast(error.message, "error");
  }
}

function setPage(page) {
  state.page = page;
  for (const section of document.querySelectorAll(".page")) {
    section.hidden = section.id !== `page-${page}`;
  }
  for (const button of document.querySelectorAll(".nav-item")) {
    button.classList.toggle("active", button.dataset.page === page);
  }
  const labels = { chat: "Chat", knowledge: "Knowledge base", training: "Fine-tuning data" };
  elements.pageTitle.textContent = labels[page];
  if (page === "knowledge") loadDocuments();
  if (page === "training") loadExamples();
}

function saveChat() {
  try {
    localStorage.setItem("r10n-local-chat", JSON.stringify(state.messages));
  } catch {
    showToast("This chat is too large to save in browser storage.", "error");
  }
}

function addMessage(role, content) {
  state.messages.push({ role, content });
  renderMessages();
  saveChat();
}

function renderMessages() {
  elements.messages.replaceChildren();
  elements.welcome.hidden = state.messages.length > 0;
  for (const message of state.messages) {
    const row = document.createElement("article");
    row.className = `message-row ${message.role}`;
    const avatar = document.createElement("div");
    avatar.className = `message-avatar ${message.role}`;
    avatar.textContent = message.role === "user" ? "A" : "q";
    const content = document.createElement("div");
    content.className = "message-content";
    const label = document.createElement("div");
    label.className = "message-label";
    label.textContent = message.role === "user" ? "You" : "R10N";
    const text = document.createElement("div");
    text.className = "message-text";
    text.textContent = message.content;
    content.append(label, text);
    row.append(avatar, content);
    elements.messages.append(row);
  }
  elements.chatScroll.scrollTop = elements.chatScroll.scrollHeight;
}

function setSending(sending) {
  elements.sendButton.hidden = sending;
  elements.stopButton.hidden = !sending;
  elements.promptInput.disabled = sending;
}

function appendToLastAssistant(text) {
  const last = state.messages[state.messages.length - 1];
  if (last?.role !== "assistant") return;
  last.content += text;
  const lastText = elements.messages.lastElementChild?.querySelector(".message-text");
  if (lastText) lastText.textContent = last.content;
  elements.chatScroll.scrollTop = elements.chatScroll.scrollHeight;
}

async function sendMessage(messageText = elements.promptInput.value) {
  const content = messageText.trim();
  if (!content || state.abortController) return;
  if (!elements.modelSelect.value) {
    showToast("Select a model before sending a message.", "error");
    return;
  }

  elements.promptInput.value = "";
  addMessage("user", content);
  state.messages.push({ role: "assistant", content: "" });
  renderMessages();
  saveChat();
  state.abortController = new AbortController();
  setSending(true);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: state.abortController.signal,
      body: JSON.stringify({
        model: elements.modelSelect.value,
        messages: [systemMessage, ...state.messages.slice(0, -1).slice(-59)].map((item) => ({
          role: item.role,
          content: item.content
        })),
        useKnowledge: document.getElementById("use-knowledge").checked
      })
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || `Ollama returned HTTP ${response.status}.`);
    }
    if (!response.body) throw new Error("The browser could not read the model response stream.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const part = JSON.parse(line);
        if (part.error) throw new Error(part.error);
        if (part.message?.content) appendToLastAssistant(part.message.content);
      }
      if (done) break;
    }
    if (buffer.trim()) {
      const part = JSON.parse(buffer);
      if (part.error) throw new Error(part.error);
      if (part.message?.content) appendToLastAssistant(part.message.content);
    }
    if (!state.messages[state.messages.length - 1]?.content) {
      state.messages.pop();
      showToast("The model returned an empty response.", "error");
    }
    saveChat();
  } catch (error) {
    if (error.name !== "AbortError") {
      const assistant = state.messages[state.messages.length - 1];
      if (assistant?.role === "assistant" && !assistant.content) {
        assistant.content = `I couldn't complete that request. ${error.message}`;
        renderMessages();
      } else {
        showToast(error.message, "error");
      }
    } else if (state.messages[state.messages.length - 1]?.role === "assistant" &&
      !state.messages[state.messages.length - 1].content) {
      state.messages.pop();
      renderMessages();
    }
    saveChat();
  } finally {
    state.abortController = null;
    setSending(false);
    elements.promptInput.focus();
  }
}

async function loadDocuments() {
  try {
    const result = await api("/api/knowledge");
    state.documents = result.documents;
    renderDocuments();
  } catch (error) {
    elements.documentCount.textContent = "Could not load documents";
    showToast(error.message, "error");
  }
}

function renderDocuments() {
  elements.documentCount.textContent = `${state.documents.length} document${state.documents.length === 1 ? "" : "s"}`;
  elements.documentList.replaceChildren();
  if (!state.documents.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Your library is empty. Add a text document to give chat some local references.";
    elements.documentList.append(empty);
    return;
  }
  for (const documentInfo of state.documents) {
    const row = document.createElement("div");
    row.className = "document-row";
    const icon = document.createElement("div");
    icon.className = "file-icon";
    icon.textContent = documentInfo.name.split(".").pop().toUpperCase().slice(0, 4);
    const copy = document.createElement("div");
    copy.className = "document-copy";
    const name = document.createElement("strong");
    name.textContent = documentInfo.name;
    const size = document.createElement("small");
    size.textContent = formatBytes(documentInfo.size);
    copy.append(name, size);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "icon-button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${documentInfo.name}`);
    remove.addEventListener("click", () => deleteDocument(documentInfo));
    row.append(icon, copy, remove);
    elements.documentList.append(row);
  }
}

function formatBytes(bytes) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

async function uploadDocument(file) {
  if (!file) return;
  if (file.size > 1024 * 1024) {
    showToast("Each document must be no larger than 1 MB.", "error");
    return;
  }
  try {
    const content = await file.text();
    await api("/api/knowledge", {
      method: "POST",
      body: JSON.stringify({ name: file.name, content })
    });
    showToast(`${file.name} added to your local library.`, "success");
    await loadDocuments();
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function deleteDocument(documentInfo) {
  try {
    await api(`/api/knowledge?id=${encodeURIComponent(documentInfo.id)}`, { method: "DELETE" });
    await loadDocuments();
    showToast("Document removed.", "success");
  } catch (error) {
    showToast(error.message, "error");
  }
}

async function loadExamples() {
  try {
    const result = await api("/api/training/examples");
    state.examples = result.examples;
    renderExamples();
  } catch (error) {
    showToast(error.message, "error");
  }
}

function renderExamples() {
  elements.exampleCount.textContent = String(state.examples.length);
  elements.downloadDataset.disabled = state.examples.length === 0;
  elements.clearDataset.disabled = state.examples.length === 0;
  elements.exampleList.replaceChildren();
  if (!state.examples.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state compact-empty";
    empty.textContent = "No examples yet. Add your first instruction and ideal response.";
    elements.exampleList.append(empty);
    return;
  }
  state.examples.forEach((example, index) => {
    const row = document.createElement("div");
    row.className = "example-row";
    const text = document.createElement("p");
    text.textContent = example.instruction;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "icon-button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove training example ${index + 1}`);
    remove.addEventListener("click", () => updateExamples(state.examples.filter((_, itemIndex) => itemIndex !== index)));
    row.append(text, remove);
    elements.exampleList.append(row);
  });
}

async function updateExamples(examples) {
  try {
    await api("/api/training/examples", {
      method: "PUT",
      body: JSON.stringify({ examples })
    });
    state.examples = examples;
    renderExamples();
    return true;
  } catch (error) {
    showToast(error.message, "error");
    return false;
  }
}

function downloadDataset() {
  const content = state.examples.map((example) => JSON.stringify(example)).join("\n");
  const blob = new Blob([`${content}\n`], { type: "application/jsonl" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "frontend-defensive-security.jsonl";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => setPage(button.dataset.page));
});

document.getElementById("new-chat").addEventListener("click", () => {
  state.messages = [];
  renderMessages();
  saveChat();
  setPage("chat");
  elements.promptInput.focus();
});

document.getElementById("refresh-status").addEventListener("click", refreshStatus);
elements.sendButton.addEventListener("click", () => sendMessage());
elements.stopButton.addEventListener("click", () => state.abortController?.abort());
elements.promptInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});
document.querySelectorAll(".prompt-card").forEach((card) => {
  card.addEventListener("click", () => {
    elements.promptInput.value = card.dataset.prompt;
    elements.promptInput.focus();
    elements.promptInput.dispatchEvent(new Event("input"));
  });
});
document.getElementById("knowledge-file").addEventListener("change", async (event) => {
  for (const file of event.target.files) await uploadDocument(file);
  event.target.value = "";
});
document.getElementById("training-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const category = document.getElementById("example-category").value;
  const instruction = document.getElementById("example-instruction").value.trim();
  const input = document.getElementById("example-input").value.trim();
  const output = document.getElementById("example-output").value.trim();
  if (!instruction || !output) return showToast("Add both an instruction and an ideal response.", "error");
  const categoryPrefix = category === "defensive-security" ? "[Defensive cybersecurity] " : "[Frontend engineering] ";
  const saved = await updateExamples([...state.examples, { instruction: `${categoryPrefix}${instruction}`, input, output }]);
  if (!saved) return;
  document.getElementById("training-form").reset();
  showToast("Training example saved locally.", "success");
});
elements.downloadDataset.addEventListener("click", downloadDataset);
elements.clearDataset.addEventListener("click", async () => {
  if (window.confirm("Remove all locally saved training examples?")) await updateExamples([]);
});

try {
  const saved = JSON.parse(localStorage.getItem("r10n-local-chat") || "[]");
  if (Array.isArray(saved)) state.messages = saved.filter((item) =>
    item && ["user", "assistant"].includes(item.role) && typeof item.content === "string"
  );
} catch {
  state.messages = [];
}
renderMessages();
refreshStatus();
