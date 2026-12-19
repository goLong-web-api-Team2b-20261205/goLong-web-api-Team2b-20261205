const delayMs = 300;
const maxSuggestions = 4;

export function setupIngredientSuggestions({
  input, list, status, selectedIngredients, addIngredient, fetchSuggestions,
}) {
  let timer;
  let request;
  let composing = false;

  function close() {
    clearTimeout(timer);
    request?.abort();
    list.replaceChildren();
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    status.textContent = "";
  }

  function show(suggestions) {
    // 追加済みと重複を先に除き、APIの順序のまま最大4件を表示します。
    const seen = new Set(selectedIngredients);
    for (const { name, key } of suggestions) {
      if (seen.has(key)) continue;
      seen.add(key);
      const option = document.createElement("li");
      option.setAttribute("role", "option");
      option.textContent = name;
      // クリックより先に入力欄のblurで候補が消えるのを防ぎます。
      option.addEventListener("pointerdown", event => event.preventDefault());
      option.addEventListener("click", () => addIngredient(key));
      list.append(option);
      if (list.children.length === maxSuggestions) break;
    }
    if (!list.children.length) {
      status.textContent = "候補なし";
      return;
    }
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  async function load(query) {
    request = new AbortController();
    const { signal } = request;
    try {
      const { suggestions } = await fetchSuggestions(query, signal);
      if (!signal.aborted) show(suggestions);
    } catch {
      if (!signal.aborted) status.textContent = "候補を取得できませんでした。食材名は直接入力できます。";
    }
  }

  function schedule() {
    // 次の通信を待つ間も、前の応答で候補を再表示させません。
    close();
    const query = input.value.normalize("NFKC").trim();
    if (Array.from(query).length < 2) return;
    timer = setTimeout(() => load(query), delayMs);
  }

  input.addEventListener("compositionstart", () => {
    composing = true;
    close();
  });
  input.addEventListener("compositionend", () => {
    composing = false;
    if (document.activeElement === input) schedule();
  });
  input.addEventListener("input", event => {
    if (!composing && !event.isComposing) schedule();
  });
  input.addEventListener("focus", schedule);
  input.addEventListener("blur", close);
  input.addEventListener("keydown", event => {
    if (composing || event.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") close();
    if (event.key === "Enter") {
      event.preventDefault();
      addIngredient(input.value);
    }
  });

  return close;
}
